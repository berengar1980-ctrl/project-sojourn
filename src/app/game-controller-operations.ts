import { shipRoleSupports } from '../core/ship-types';
import { freightManagedNpc } from '../systems/operations/freight-contract-service';
import { careerTabUnlocked, freightOfferVisible } from '../core/career-access';
import { assignPatrolInspection, interceptPatrolInspection } from './game-controller-free-patrol';
import { actFreight, freightFor, observeFreight } from './game-controller-freight';
import { operationalRoleAllowed } from '../systems/operations/ship-operation-permissions';
import type { SectorNpcState } from '../core/npc-types';
import type { ControllerEconomy } from './game-controller-economy';
import { narrowsSector } from '../data/maps/narrows-sector';
import { economyResources } from '../data/economy/economy-resources';
import { miningResources } from '../data/resources/mining-resources';
import {
  createOperationsPanel,
  type OperationsAction,
  type OperationsModel,
} from '../ui/operations/operations-panel';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

function permissions(c: ControllerRuntimeContext) {
  const nav = c.navigation.getSnapshot();
  const location = narrowsSector.locations.find((l) => l.id === nav.currentLocationId);
  const idle = !nav.isTravelling && !nav.isPursuing && !c.engagements.activePlayerCombat();
  return {
    location,
    port:
      idle &&
      c.state.mode === 'port' &&
      Boolean(location?.activities.dock) &&
      location?.stationType !== 'pirate',
    field: idle && c.state.mode === 'local-space' && Boolean(location?.activities.mine),
  };
}
function patrolTargets(
  c: ControllerRuntimeContext,
  access: { shipRole: OperationsModel['shipRole']; careerLevel: number }
) {
  const e = c.economy;
  const allowed = (id: string) =>
    !freightManagedNpc(e.trade.player, id) && !e.blockades.protectsPlayer(id);
  const offers = careerTabUnlocked(access, 'pirate-hunt')
    ? e.patrol.offers().filter((o) => o.kind !== 'route' && allowed(o.targetId))
    : [];
  const free = new Set(e.sectorNpcs.npcs.filter((n) => !n.combatMovement).map((n) => n.id));
  return {
    raids: careerTabUnlocked(access, 'intervention')
      ? c.engagements.patrolDistress().filter((r) => allowed(r.attackerId))
      : [],
    defense: careerTabUnlocked(access, 'military')
      ? offers.find(
          (o) =>
            o.kind === 'military' && o.targetId !== c.navigation.getSnapshot().currentLocationId
        )
      : undefined,
    escorts: careerTabUnlocked(access, 'escort') ? offers.filter((o) => o.kind === 'escort') : [],
    huntTargets: offers
      .filter((o) => o.kind === 'bounty' && free.has(o.targetId))
      .map((o) => o.targetId),
    offers: careerTabUnlocked(access, 'bounty') ? offers.filter((o) => o.kind === 'bounty') : [],
  };
}
function operationsModel(c: ControllerRuntimeContext): OperationsModel {
  const { economy: e, state } = c;
  const p = permissions(c);
  const freight = freightFor(e.trade)?.snapshot(
    shipRoleSupports(state.activeShip.role, 'freighter')
  );
  const access = { shipRole: state.activeShip.role, careerLevel: state.missionTestLevel ?? 1 };
  return {
    ...(freight && {
      freight: {
        ...freight,
        offers: freight.offers.filter((offer) =>
          freightOfferVisible(access, offer.signal || offer.deadline !== undefined)
        ),
      },
    }),
    supply: freightFor(e.trade)?.supplyBoard(access.shipRole, access.careerLevel),
    credits: e.trade.player.credits,
    ...access,
    underworldContact:
      e.smuggling.state.hiddenHoldIntelContacted || e.smuggling.state.hiddenHoldIntel,
    wreckClaims: e.wreckClaims.snapshot(e.situations.currentDay),
    port: p.port,
    patrolShip: state.activeShip.role === 'patrol',
    starMap: state.mode === 'star-map',
    locationId: p.location?.id ?? null,
    locationName: p.location?.name ?? 'Unterwegs',
    locations: e.markets
      .snapshot()
      .filter((m) => m.needs.size > 0)
      .map((m) => ({
        id: m.locationId,
        name: narrowsSector.locations.find((l) => l.id === m.locationId)?.name ?? m.locationId,
        resources: [...m.needs].map((id) => ({
          id,
          name: economyResources.find((r) => r.id === id)?.name ?? id,
        })),
      })),
    pirates: e.blockades.available().map((n) => ({ id: n.id, name: n.name })),
    blockades: e.blockades.snapshot(),
    patrol: e.patrol.snapshot(),
    ...patrolTargets(c, access),
    claims: e.asteroidClaims.snapshot().claims,
    names: Object.fromEntries(
      [
        ...narrowsSector.locations,
        ...economyResources,
        ...miningResources,
        ...e.sectorNpcs.npcs,
        { id: 'player', name: 'Eigene Konzession' },
      ].map((x) => [x.id, x.name])
    ),
  };
}
function pursueBounty(c: ControllerRuntimeContext, m: OperationsModel, id: string): boolean {
  if (
    !m.starMap ||
    !m.patrol.mandate ||
    !m.patrol.assignments.some(
      (a) => a.kind === 'bounty' && a.status === 'active' && a.targetId === id
    )
  )
    return false;
  const e = c.economy;
  if (
    !e.patrol.offers().some((o) => o.kind === 'bounty' && o.targetId === id) ||
    freightManagedNpc(e.trade.player, id) ||
    e.blockades.protectsPlayer(id) ||
    c.shipOperations.snapshot(c.state.activeShip, 1).fuel <= 0
  )
    return false;
  if (!c.engagements.attackNpc(id)) return false;
  c.state.selectedNpcId = id;
  return true;
}
function dispatchPatrol(
  c: ControllerRuntimeContext,
  m: OperationsModel,
  action: string,
  value: string
) {
  if (
    !m.starMap ||
    !m.patrol.mandate ||
    !careerTabUnlocked(m, action) ||
    c.shipOperations.snapshot(c.state.activeShip, 1).fuel <= 0
  )
    return false;
  const [id, victim] = value.split('|');
  if (!id) return false;
  const ok =
    action === 'intervention'
      ? victim &&
        m.raids?.some((r) => r.attackerId === id && r.targetId === victim) &&
        c.engagements.interceptRaid(id, victim)
      : m.huntTargets?.includes(id) && c.engagements.attackNpc(id);
  if (!ok) return false;
  c.state.selectedNpcId = id;
  return true;
}
function escortAction(c: ControllerRuntimeContext, m: OperationsModel, action: string, id: string) {
  const patrol = c.economy.patrol;
  if (action === 'escort-accept')
    return Boolean(
      m.port &&
      m.locationId &&
      m.escorts?.some((o) => o.targetId === id) &&
      patrol.accept('escort', id, m.locationId)
    );
  const target = patrol.activeEscort();
  if (!target) return false;
  if (action === 'escort-cancel') {
    if (!patrol.abandon(id, 'escort')) return false;
    if (c.navigation.getSnapshot().pursuitTargetId === target) c.navigation.stopPursuit();
    return true;
  }
  const npc = c.economy.sectorNpcs.npcs.find((n) => n.id === target);
  if (
    !npc ||
    !m.starMap ||
    c.engagements.activePlayerCombat() ||
    c.shipOperations.snapshot(c.state.activeShip, 1).fuel <= 0
  )
    return false;
  c.fuelJourney.cancel();
  c.navigation.startPursuit(target, c.economy.sectorNpcs.livePosition(npc));
  c.state.selectedNpcId = target;
  return true;
}
function patrolAction(
  c: ControllerRuntimeContext,
  m: OperationsModel,
  action: OperationsAction,
  values: string[]
): boolean {
  if (!m.patrolShip || c.world.inForeignSystem()) return false;
  const id = values[0] ?? '';
  if (action === 'defense-cancel') return c.economy.patrol.abandon(id, 'military');
  if (action === 'defense-accept')
    return Boolean(
      m.port &&
      m.locationId &&
      m.defense &&
      m.defense.targetId === id &&
      c.economy.patrol.accept('military', m.defense.targetId, m.locationId)
    );
  if (action.startsWith('escort-')) return escortAction(c, m, action, id);
  if (action === 'customs')
    return m.port && careerTabUnlocked(m, 'customs') && assignPatrolInspection(c, true);
  if (action === 'pirate-hunt' || action === 'intervention')
    return dispatchPatrol(c, m, action, id);
  if (action === 'accept' || action.startsWith('bounty-')) return bountyAction(c, m, action, id);
  return inspectionAction(c, m, action);
}
function bountyAction(c: ControllerRuntimeContext, m: OperationsModel, action: string, id: string) {
  const e = c.economy;
  if (action === 'bounty-cancel') return e.patrol.abandonBounty(id);
  if (action === 'accept')
    return Boolean(
      m.port &&
      m.locationId &&
      m.offers.some((o) => o.targetId === id) &&
      e.patrol.accept('bounty', id, m.locationId)
    );
  return action === 'bounty-pursue' && pursueBounty(c, m, id);
}
function inspectionAction(c: ControllerRuntimeContext, m: OperationsModel, action: string) {
  const e = c.economy;
  let ok = false;
  if (action === 'enlist' && m.port && m.patrolShip && m.locationId)
    ok = e.patrol.enlist(m.locationId);
  if (action === 'resign') {
    e.patrol.resign();
    ok = true;
  }
  if (action === 'inspection-order' && m.port) ok = assignPatrolInspection(c);
  if (action === 'inspection-intercept' && m.patrolShip && m.patrol.inspectionTargetId)
    ok = interceptPatrolInspection(c, m.patrol.inspectionTargetId);
  if (action === 'inspection-cancel' && m.patrolShip) {
    if (c.navigation.getSnapshot().pursuitTargetId === e.patrol.inspectionTarget())
      c.navigation.stopPursuit();
    e.patrol.cancelInspection();
    ok = true;
  }
  if (action === 'reward' && m.port && m.locationId) ok = e.patrol.claimReward(m.locationId) > 0;
  return ok;
}
function supplyAction(
  c: ControllerRuntimeContext,
  m: OperationsModel,
  action: string,
  value: string
): boolean {
  const service = freightFor(c.economy.trade);
  if (!service || c.world.inForeignSystem()) return false;
  service.refresh(c.economy.situations.currentDay);
  if (action === 'supply-cancel') return service.cancelSupply(value);
  if (!m.port || !m.locationId) return false;
  if (action === 'supply-deliver') return service.deliverSupply(m.shipRole, value, m.locationId);
  const [id, reward] = value.split('|');
  return (
    action === 'supply-accept' &&
    careerTabUnlocked(m, 'supply') &&
    service.acceptSupply(m.shipRole, id ?? '', Number(reward), m.careerLevel)
  );
}
function act(c: ControllerRuntimeContext, action: OperationsAction, values: string[]): string {
  const m = operationsModel(c),
    e = c.economy,
    id = values[0] ?? '';
  let ok = false;
  if (action.startsWith('supply-')) ok = supplyAction(c, m, action, id);
  if (action.startsWith('freight-')) ok = actFreight(c, action, id);
  if (
    action === 'order' &&
    careerTabUnlocked(m, 'blockades') &&
    m.port &&
    operationalRoleAllowed(m.shipRole, 'blockade')
  )
    ok = e.blockades.order('player', id, values[1] ?? '', values.slice(3), Number(values[2]));
  if (action === 'cancel') ok = e.blockades.cancel(id);
  if (
    [
      'enlist',
      'resign',
      'accept',
      'bounty-pursue',
      'bounty-cancel',
      'reward',
      'pirate-hunt',
      'intervention',
      'customs',
      'defense-accept',
      'defense-cancel',
      'escort-accept',
      'escort-cancel',
      'escort-follow',
      'inspection-order',
      'inspection-intercept',
      'inspection-cancel',
    ].includes(action)
  )
    ok = patrolAction(c, m, action, values);
  if (action === 'claim-route' && shipRoleSupports(m.shipRole, 'mining')) {
    const [fieldId, asteroidId] = id.split('|');
    const known = e.asteroidClaims
      .snapshot()
      .claims.some((claim) => claim.locationId === fieldId && claim.asteroidId === asteroidId);
    if (known && fieldId && asteroidId) {
      c.state.selectedClaimTarget = { locationId: fieldId, asteroidId };
      c.navigation.selectDestination(fieldId);
      ok = true;
    }
  }
  if (action === 'navigate') {
    c.navigation.selectDestination(id);
    ok = true;
  }
  const message = actionMessage(ok, action, m);
  c.systemLog.write('AUFTRÄGE > ' + message);
  return message;
}
function actionMessage(ok: boolean, action: OperationsAction, m: OperationsModel) {
  if (!ok && action === 'customs' && m.port && m.patrol.mandate && careerTabUnlocked(m, 'customs'))
    return 'Kein verfügbares Schiff mit aktuellem Zollverdacht.';
  return ok
    ? 'Auftrag ausgeführt.'
    : 'Nicht möglich: Ort, Schiff, Guthaben oder Verfügbarkeit prüfen.';
}
export function mountControllerOperations(c: ControllerRuntimeContext, onClose: () => void) {
  return createOperationsPanel({
    root: c.root,
    onClose,
    model: () => operationsModel(c),
    quote: (ids, days) => c.economy.blockades.quote(ids, days),
    act: (action, values) => act(c, action, values),
  });
}

function canIntervene({ state, economy }: Pick<ControllerRuntimeContext, 'state' | 'economy'>) {
  return (
    careerTabUnlocked(
      { shipRole: state.activeShip.role, careerLevel: state.missionTestLevel ?? 1 },
      'intervention'
    ) && economy.patrol.snapshot().mandate
  );
}
export function operationsCombatHooks(
  economy: ControllerEconomy,
  state: ControllerRuntimeContext['state'],
  authorizedAttack: (npc: SectorNpcState) => boolean = () => false
) {
  return {
    patrolOnDuty: () => canIntervene({ state, economy }),
    playerProtectedFromPirate: (npc: SectorNpcState) =>
      economy.blockades.protectsPlayer(npc.id) ||
      (Boolean(npc.pirate) && economy.protectsPirate(npc.factionId)),
    mayInitiateAttack: (npc: SectorNpcState) =>
      economy.blockades.mayAttack(npc.id) && !freightManagedNpc(economy.trade.player, npc.id),
    protectsNpc: (attacker: SectorNpcState, defender: SectorNpcState) =>
      economy.blockades.protectsOwner(attacker.id, defender.id),
    onPlayerAttack: (npc: SectorNpcState) => {
      if (!authorizedAttack(npc)) economy.patrol.recordAttack(npc);
    },
    onPlayerVictory: (id: string) =>
      economy.patrol.recordVictory(id, state.activeShip.role === 'patrol'),
  };
}
export function observeControllerOperations(c: ControllerRuntimeContext, seconds: number): void {
  observeFreight(c);
  const nav = c.navigation.getSnapshot();
  const location = !nav.isTravelling && !nav.isPursuing ? nav.currentLocationId : null;
  const { patrol, sectorNpcs } = c.economy;
  const onDuty = c.state.activeShip.role === 'patrol';
  patrol.observeArrival(
    onDuty && c.state.mode === 'star-map' && !c.world.inForeignSystem() ? location : null,
    seconds
  );
  const id = patrol.activeEscort();
  if (!id) return;
  const target = sectorNpcs.npcs.find((n) => n.id === id);
  const point =
    target && onDuty && c.state.mode === 'star-map' && !c.world.inForeignSystem()
      ? sectorNpcs.livePosition(target)
      : null;
  const range = point
    ? Math.hypot(point.x - nav.currentPosition.x, point.y - nav.currentPosition.y)
    : Infinity;
  const result = patrol.observeEscort(seconds, range);
  if (!result) return;
  if (nav.pursuitTargetId === id) c.navigation.stopPursuit();
  c.systemLog.write(
    result === 'completed'
      ? 'GELEIT > Abgeschlossen · im Hafen abrechnen'
      : 'GELEIT > Ziel verloren'
  );
}
