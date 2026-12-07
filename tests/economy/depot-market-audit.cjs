'use strict';

const assert = require('node:assert/strict');

const DEPOTS = ['logistics-depot-alpha', 'logistics-depot-beta', 'logistics-depot-gamma'];
const cargoUnits = (npc) => Object.values(npc.cargo).reduce((sum, amount) => sum + amount, 0);
const total = (values) => values.reduce((sum, value) => sum + value, 0);

function counter(record, id, amount) {
  record[id] = (record[id] ?? 0) + amount;
}

function readDepot(physical, state, id) {
  const source = 'depot-stock:' + id;
  const stock = Object.values(physical.pools).map((pool) => pool.physicalStocks?.[source] ?? 0);
  const basis = Object.values(physical.pools).map((pool) => pool.depotCostBasis?.[source] ?? 0);
  const leases = state.leases.filter((lease) => lease.depotId === id);
  const lots = leases.flatMap((lease) => Object.values(lease.lots));
  return {
    stock: total(stock),
    stockCost: total(basis),
    repaid: state.repaid[id] ?? 0,
    inTransit: total(lots.map((lot) => lot.quantity)),
    outstandingCost: total(lots.map((lot) => lot.cost)),
    concessions: leases.length,
    extraSlots: state.extraSlots?.[id] ?? 0,
  };
}

function observeTransactions(logistics, depots, deliveriesByRole, pickupsByShip, depotSales) {
  for (const method of ['choose', 'deliverWorker', 'transferAtDepot']) {
    const original = logistics[method].bind(logistics);
    logistics[method] = (npc, ...args) => {
      const row = depots[npc.locationId];
      if (!row) return original(npc, ...args);
      const before = cargoUnits(npc);
      const credits = npc.credits;
      const result = original(npc, ...args);
      const change = cargoUnits(npc) - before;
      if (change < 0) {
        const paid = npc.credits - credits;
        assert(paid > 0);
        row.delivered -= change;
        row.deliveries++;
        row.paid += paid;
        counter(deliveriesByRole, npc.job ?? npc.role, -change);
      } else if (change > 0) {
        assert(npc.credits <= credits, 'pickup must charge in advance');
        row.pickupPayments += credits - npc.credits;
        row.collected += change;
        row.pickups++;
        counter(pickupsByShip, npc.id, change);
      }
      return result;
    };
  }
  const settle = logistics.settle.bind(logistics);
  logistics.settle = (npc, resourceId, moved, gross) => {
    const lease = logistics.exportState().leases.find((entry) => entry.npcId === npc.id);
    const lot = lease?.lots[resourceId];
    if (!lot) return settle(npc, resourceId, moved, gross);
    const row = depots[lease.depotId];
    const credits = npc.credits;
    const sold = Math.min(moved, lot.quantity);
    settle(npc, resourceId, moved, gross);
    row.sold += sold;
    row.saleRevenue += Math.round((gross * sold) / moved);
    row.bonus += npc.credits - credits;
    counter(depotSales, resourceId, sold);
  };
}

function createMarketObserver(markets, resources) {
  const rows = Object.fromEntries(
    resources.map((resource) => [
      resource.id,
      { basePrice: resource.basePrice, priceSum: 0, samples: 0, empty: 0, min: Infinity, max: 0 },
    ])
  );
  let dayCount = 0;
  let latest = {};
  function observe() {
    dayCount++;
    latest = {};
    for (const market of markets.snapshot()) {
      for (const [id, entry] of Object.entries(market.entries)) {
        const row = rows[id];
        const day = (latest[id] ??= { price: 0, entries: 0, empty: 0, stock: 0 });
        row.priceSum += entry.price;
        row.samples++;
        row.empty += Number(entry.stock === 0);
        row.min = Math.min(row.min, entry.price);
        row.max = Math.max(row.max, entry.price);
        day.price += entry.price;
        day.entries++;
        day.empty += Number(entry.stock === 0);
        day.stock += entry.stock;
      }
    }
  }
  observe();
  const initial = latest;
  return {
    observe,
    report() {
      const result = Object.entries(rows).map(([id, row]) => {
        const now = latest[id];
        const start = initial[id];
        return {
          id,
          basePrice: row.basePrice,
          initialPrice: start ? Math.round(start.price / start.entries) : null,
          finalPrice: now ? Math.round(now.price / now.entries) : null,
          meanPrice: row.samples ? Math.round(row.priceSum / row.samples) : null,
          minPrice: row.samples ? row.min : null,
          maxPrice: row.samples ? row.max : null,
          emptyShare: row.samples ? Number((row.empty / row.samples).toFixed(4)) : null,
          finalStock: now?.stock ?? 0,
          finalEmpty: now?.empty ?? 0,
        };
      });
      return {
        daysObserved: dayCount - 1,
        initialStock: total(Object.values(initial).map((row) => row.stock)),
        finalStock: total(Object.values(latest).map((row) => row.stock)),
        emptyMarketEntryShare:
          total(Object.values(rows).map((row) => row.empty)) /
          Math.max(1, total(Object.values(rows).map((row) => row.samples))),
        resources: result,
      };
    },
  };
}

function initialDepotRows() {
  return Object.fromEntries(
    DEPOTS.map((id) => [
      id,
      {
        delivered: 0,
        collected: 0,
        deliveries: 0,
        pickups: 0,
        paid: 0,
        sold: 0,
        saleRevenue: 0,
        bonus: 0,
        peakStock: 0,
        pickupPayments: 0,
        emptyDays: 0,
        extraSlotDays: 0,
      },
    ])
  );
}

function observeWorkerDecisions(logistics) {
  const workerDecisions = {};
  logistics.observeWorkerDecisions?.((decision) => {
    const role = (workerDecisions[decision.role] ??= {});
    const row = (role[decision.outcome] ??= { count: 0, marketScoreSum: 0, depotScoreSum: 0 });
    row.count++;
    row.marketScoreSum += decision.marketScore;
    row.depotScoreSum += decision.depotScore;
  });
  return workerDecisions;
}

function createDepotMarketAudit(logistics, physical, markets, resources, ships) {
  assert(logistics, 'depot logistics must be enabled in the horizon audit');
  const depots = initialDepotRows();
  const deliveriesByRole = {};
  const pickupsByShip = {};
  const depotSales = {};
  const workerDecisions = observeWorkerDecisions(logistics);
  const salesByRole = {};
  const salesByMarket = {};
  const salesByResource = {};
  const market = createMarketObserver(markets, resources);
  let peakConcessions = 0;
  let minimumUnlicensedActive = Infinity;
  let lastDay = 0;
  observeTransactions(logistics, depots, deliveriesByRole, pickupsByShip, depotSales);

  function observeDay(day) {
    lastDay = day;
    const state = logistics.exportState();
    assert(state.leases.length <= 8);
    assert.equal(new Set(state.leases.map((lease) => lease.npcId)).size, state.leases.length);
    assert(state.leases.every((lease) => lease.remaining >= 0 && lease.remaining <= 3));
    peakConcessions = Math.max(peakConcessions, state.leases.length);
    const active = ships.filter(
      (ship) => ship.job === 'freighter' && ship.retiredUntilDay === undefined
    );
    const unlicensed = active.filter(
      (ship) => !state.leases.some((lease) => lease.npcId === ship.id)
    ).length;
    minimumUnlicensedActive = Math.min(minimumUnlicensedActive, unlicensed);
    for (const id of DEPOTS) {
      const row = depots[id];
      const now = readDepot(physical, state, id);
      assert(now.concessions <= 4 && now.stockCost >= 0);
      assert.equal(now.stock, row.delivered - row.collected, id + ' stock reconciliation');
      assert.equal(now.repaid, row.pickupPayments, id + ' pickup payment reconciliation');
      assert.equal(now.stockCost, row.paid - now.repaid, id + ' stock cost reconciliation');
      assert.equal(now.outstandingCost, 0, id + ' prepaid cargo cannot carry debt');
      row.peakStock = Math.max(row.peakStock, now.stock);
      row.emptyDays += Number(now.stock === 0);
      row.extraSlotDays += Number(now.extraSlots > 0);
    }
    market.observe();
  }
  return {
    observeDay,
    recordSale(npc, id, quantity, gross) {
      const role = npc.job ?? npc.role;
      const row = (salesByRole[role] ??= { units: 0, revenue: 0, transactions: 0 });
      row.units += quantity;
      row.revenue += gross;
      row.transactions++;
      counter(salesByMarket, npc.locationId, quantity);
      counter(salesByResource, id, quantity);
    },
    depotReport() {
      const state = logistics.exportState();
      const sites = DEPOTS.map((id) => {
        const row = depots[id];
        const now = readDepot(physical, state, id);
        return {
          id,
          ...row,
          ...now,
          netCreditsCreated: row.paid - now.repaid,
        };
      });
      return {
        days: lastDay,
        grants: state.serial,
        distinctWinners: Object.keys(state.lastWon).length,
        peakConcessions,
        minimumUnlicensedActive: Number.isFinite(minimumUnlicensedActive)
          ? minimumUnlicensedActive
          : null,
        sites,
        deliveriesByRole,
        workerDecisions,
        pickupsByShip,
        depotSales,
        noDelivery: sites.every((site) => site.delivered === 0),
        noPickup: sites.every((site) => site.collected === 0),
      };
    },
    marketReport() {
      const depotSold = total(Object.values(depotSales));
      return {
        ...market.report(),
        salesByRole,
        salesByMarket,
        salesByResource,
        depotSold,
        nonDepotFreighterSales: (salesByRole.freighter?.units ?? 0) - depotSold,
      };
    },
  };
}

module.exports = { createDepotMarketAudit };
