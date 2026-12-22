import type { ParallelNativeDuels } from './parallel-native-duels';
import type { StrategicCombatService } from './strategic-combat-service-types';
import type { MutableCombatant, StrategicCombatSnapshot } from './strategic-combat-types';
import { getShipMine } from '../../data/combat/ship-mines';
import { mineDetection } from './combat-route-steering';

function orientPlayerMines(model: StrategicCombatSnapshot, viewer?: MutableCombatant) {
  return model.mines.map((mine) => {
    const definition = getShipMine(mine.mineId);
    const own = mine.sourceShipId
      ? mine.sourceShipId === model.defender.id
      : mine.owner === 'defender';
    return {
      ...mine,
      owner: own ? ('attacker' as const) : ('defender' as const),
      detection: own
        ? ('identified' as const)
        : viewer && definition
          ? mineDetection(definition, viewer, mine.position)
          : ('hidden' as const),
    };
  });
}

function flip(side: 'attacker' | 'defender') {
  return side === 'attacker' ? ('defender' as const) : ('attacker' as const);
}
function flipOwner<T extends { owner: 'attacker' | 'defender' }>(item: T) {
  return { ...item, owner: flip(item.owner) };
}
function flipImpact(hit: NonNullable<StrategicCombatSnapshot['lastImpact']>) {
  return { ...hit, target: flip(hit.target) };
}

function orientPlayerSnapshot(
  model: StrategicCombatSnapshot,
  playerId: string,
  hideEffects = false,
  viewer?: MutableCombatant
): StrategicCombatSnapshot {
  if (hideEffects) model = { ...model, projectiles: [], beams: [], mines: [], thrownAsteroids: [] };
  if (model.attacker.id === playerId) return model;
  return {
    ...model,
    attacker: model.defender,
    defender: model.attacker,
    winner:
      model.winner === 'attacker'
        ? 'defender'
        : model.winner === 'defender'
          ? 'attacker'
          : model.winner,
    boardingInitiator:
      model.boardingInitiator === 'attacker'
        ? 'defender'
        : model.boardingInitiator === 'defender'
          ? 'attacker'
          : null,
    grapple: model.grapple && {
      ...model.grapple,
      owner: model.grapple.owner === 'attacker' ? 'defender' : 'attacker',
    },
    grappleUsed: { attacker: model.grappleUsed.defender, defender: model.grappleUsed.attacker },
    mines: orientPlayerMines(model, viewer),
    projectiles: model.projectiles.map(flipOwner),
    beams: model.beams.map(flipOwner),
    thrownAsteroids: model.thrownAsteroids.map(flipOwner),
    recentImpacts: model.recentImpacts.map(flipImpact),
    lastImpact: model.lastImpact && flipImpact(model.lastImpact),
    combatLog: model.combatLog.map((entry) =>
      entry.side === 'system' ? entry : { ...entry, side: flip(entry.side) }
    ),
  };
}

export function playerCombatView(
  service: StrategicCombatService,
  fleet: ParallelNativeDuels,
  playerId: string,
  fallback: () => StrategicCombatSnapshot
): StrategicCombatService {
  const owner = () => fleet.getCombatOwner(playerId);
  const mapSide = (side: 'attacker' | 'defender'): 'attacker' | 'defender' => {
    const current = owner();
    if (!current || side === 'attacker') return current?.side ?? side;
    return current.side === 'attacker' ? 'defender' : 'attacker';
  };
  return {
    ...service,
    getPlayerFlightActor() {
      const current = owner();
      const actor = current?.service.getParallelActor?.(current.side);
      return actor?.setup.id === playerId ? actor : undefined;
    },
    getSnapshot() {
      const boarding = fleet.boardingService(playerId);
      if (boarding) return orientPlayerSnapshot(boarding.getSnapshot(), playerId, true);
      const current = owner();
      return current
        ? orientPlayerSnapshot(
            current.service.getSnapshot(),
            playerId,
            false,
            current.service.getParallelActor?.(current.side)
          )
        : fallback();
    },
    getStatus() {
      const current = owner();
      if (!current) return service.getStatus();
      const status = current.service.getStatus();
      if (current.side === 'attacker') return status;
      return {
        ...status,
        attackerId: status.defenderId,
        defenderId: status.attackerId,
        winner:
          status.winner === 'attacker'
            ? 'defender'
            : status.winner === 'defender'
              ? 'attacker'
              : status.winner,
      };
    },
    setTactic(side, tactic) {
      owner()?.service.setTactic(mapSide(side), tactic);
    },
    fireGrapple(side) {
      return owner()?.service.fireGrapple(mapSide(side)) ?? false;
    },
    surrender(side) {
      owner()?.service.surrender(mapSide(side));
    },
    resumeAfterBoarding() {
      return (
        fleet.boardingService(playerId)?.resumeAfterBoarding() ??
        owner()?.service.resumeAfterBoarding() ??
        service.resumeAfterBoarding()
      );
    },
  };
}
