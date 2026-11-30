import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export interface LegalPayment {
  readonly paid: number;
  readonly remainingDebt: number;
}

/** Every settlement debits the debtor and credits the lawful owners once. */
export function transferCredit(
  context: ControllerRuntimeContext,
  creditorId: string,
  amount: number
): void {
  if (amount <= 0) return;
  if (creditorId === 'player') {
    context.economy.trade.player.credits += amount;
    context.systemLog.write('KONZESSION > ENTSCHAEDIGUNG EINGEGANGEN: +' + amount + ' CR');
    return;
  }
  const npc = context.economy.sectorNpcs.npcs.find((entry) => entry.id === creditorId);
  if (npc) npc.credits += amount;
}

/** Shared for player, NPC miners, patrol inspections and docking. */
export function settleLegalDebt(
  context: ControllerRuntimeContext,
  shipId: string,
  debtor: { credits: number }
): LegalPayment {
  const payment = context.economy.legal.settle(shipId, debtor.credits);
  debtor.credits -= payment.paid;
  for (const transfer of payment.transfers)
    transferCredit(context, transfer.creditorId, transfer.amount);
  return { paid: payment.paid, remainingDebt: context.economy.legal.debt(shipId) };
}

export function handleNpcClaimFine(
  context: ControllerRuntimeContext,
  locationId: string,
  shipId: string,
  day: number,
  dispatch: () => void
): void {
  const { economy } = context;
  const npc = economy.sectorNpcs.npcs.find((entry) => entry.shipId + ':' + entry.id === shipId);
  if (!npc) return;
  const legal = economy.legal;
  if (npc.credits >= legal.debt(shipId) && npc.aggression < 55) {
    const payment = settleLegalDebt(context, shipId, npc);
    context.systemLog.write(
      'SEC-01 > ' + npc.name.toUpperCase() + ' ZAHLT ' + payment.paid + ' CR'
    );
    return;
  }
  legal.declareWanted(shipId);
  const report = legal.reportSighting(shipId, locationId, day, 'distress');
  if (report) {
    context.systemLog.write('SEC-01 > NOTRUF: ' + npc.name.toUpperCase() + ' ZUR FAHNDUNG');
    dispatch();
  }
}

