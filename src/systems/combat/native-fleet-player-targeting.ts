import { isFleetHostile, type FleetHostility } from './native-fleet-hostility';
import { createStrategicCombatService } from './strategic-combat-service';
import type { StrategicCombatService } from './strategic-combat-service-types';
import type {
  MutableCombatant,
  StrategicCombatArenaOptions,
  StrategicCombatObstacle,
} from './strategic-combat-types';
import type { NativeDuelShip } from './native-fleet-ship-types';
import type { NativeFleetDriver } from './native-fleet-reassignment';
import type { NativeFleetEngagement } from './native-fleet-engagements';

export interface NativeFleetPlayerTargetingContext {
  readonly services: StrategicCombatService[];
  readonly supporters: StrategicCombatService[];
  readonly actors: MutableCombatant[];
  readonly actorById: Map<string, MutableCombatant>;
  readonly drivers: NativeFleetDriver[];
  readonly teams: Map<string, string>;
  readonly escaped: ReadonlySet<string>;
  readonly hostility: FleetHostility;
  readonly arena: StrategicCombatArenaOptions;
  readonly obstacleSet: () => StrategicCombatObstacle[];
  readonly seed: number;
  readonly isFinished: () => boolean;
  readonly getEngagements: () => readonly NativeFleetEngagement[];
}

export interface NativeFleetPlayerTargeting {
  readonly linkedOpponents: Map<string, string>;
  isRedLink(sourceId: string, targetId: string): boolean;
  selectPlayerTarget(playerId: string, targetId: string): boolean;
  hostileTargets(id: string): readonly string[];
  getCombatOwner(id: string): {
    readonly service: StrategicCombatService;
    readonly side: 'attacker' | 'defender';
  } | null;
  prepareJoiningShip(
    ship: NativeDuelShip,
    conflictKey: string | undefined,
    targetId: string | undefined
  ): {
    readonly targetId: string | undefined;
    readonly link: { playerId: string; opponentId: string } | null;
  };
  joinedShip(
    link: { playerId: string; opponentId: string } | null,
    entrant: MutableCombatant
  ): void;
  resolveFreedShips(previous: readonly NativeFleetEngagement[]): void;
  restoreTargetsAfterLoss(): void;
  settleLinks(): void;
}

function actor(service: StrategicCombatService, side: 'attacker' | 'defender'): MutableCombatant {
  const value = service.getParallelActor?.(side);
  if (!value) throw new Error('Native fleet actor reference is missing');
  return value;
}

function engagementComponent(
  startId: string,
  engagements: readonly NativeFleetEngagement[]
): Set<string> {
  const component = new Set([startId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const engagement of engagements) {
      if (component.has(engagement.sourceId) && !component.has(engagement.targetId)) {
        component.add(engagement.targetId);
        expanded = true;
      }
      if (component.has(engagement.targetId) && !component.has(engagement.sourceId)) {
        component.add(engagement.sourceId);
        expanded = true;
      }
    }
  }
  return component;
}

// eslint-disable-next-line max-lines-per-function -- one coordinator keeps the shared target graph and its transitions atomic.
export function createNativeFleetPlayerTargeting(
  context: NativeFleetPlayerTargetingContext
): NativeFleetPlayerTargeting {
  const linkedOpponents = new Map<string, string>();
  const isRedLink = (sourceId: string, targetId: string) =>
    [...linkedOpponents].some(
      ([playerId, opponentId]) => sourceId === opponentId && targetId === playerId
    );

  // eslint-disable-next-line complexity -- target changes validate, transfer and relink the same live actors atomically.
  const selectPlayerTarget = (playerId: string, targetId: string): boolean => {
    const player = context.actorById.get(playerId);
    const target = context.actorById.get(targetId);
    if (
      !player ||
      !target ||
      player === target ||
      player.hullHp <= 0 ||
      target.hullHp <= 0 ||
      context.escaped.has(playerId) ||
      context.escaped.has(targetId) ||
      context.isFinished() ||
      !(
        isFleetHostile(player, target, context.teams, context.hostility) ||
        isFleetHostile(target, player, context.teams, context.hostility)
      )
    )
      return false;

    const playerServiceIndex = context.services.findIndex((service, index) => {
      const driven = context.drivers[index]!;
      const status = service.getStatus();
      return driven === 'both'
        ? status.attackerId === playerId || status.defenderId === playerId
        : driven === 'attacker'
          ? status.attackerId === playerId
          : status.defenderId === playerId;
    });
    if (playerServiceIndex < 0) return false;
    const playerService = context.services[playerServiceIndex]!;
    const oldDriver = context.drivers[playerServiceIndex]!;
    const playerSide: 'attacker' | 'defender' =
      playerService.getStatus().attackerId === playerId ? 'attacker' : 'defender';
    const opponentSide = playerSide === 'attacker' ? 'defender' : 'attacker';
    const oldOpponent = actor(playerService, opponentSide);
    if (oldOpponent.hullHp <= 0 || context.escaped.has(oldOpponent.setup.id)) return false;

    const previousEngagements = context.getEngagements();
    const playerConstellation = engagementComponent(playerId, previousEngagements);
    const targetWasInPlayerConstellation = playerConstellation.has(targetId);
    const targetWasExternalSupporter =
      !targetWasInPlayerConstellation &&
      previousEngagements.some(
        (engagement) => engagement.role === 'support' && engagement.sourceId === targetId
      );

    let playerOwnerService: StrategicCombatService;
    if (oldDriver === 'both') {
      if (!playerService.setParallelDriver?.(opponentSide)) return false;
      context.drivers[playerServiceIndex] = opponentSide;
      playerOwnerService = createStrategicCombatService(
        player.setup,
        target.setup,
        context.seed + context.services.length + 1,
        {
          ...context.arena,
          obstacles: context.obstacleSet(),
          attackerPosition: player.position,
          defenderPosition: target.position,
          attackerHeadingRadians: player.headingRadians,
          defenderHeadingRadians: target.headingRadians,
          attackerVelocity: player.velocity,
          defenderVelocity: target.velocity,
        },
        undefined,
        true,
        target,
        player
      );
      context.supporters.push(playerOwnerService);
      context.services.push(playerOwnerService);
      context.drivers.push('attacker');
    } else {
      playerOwnerService = playerService;
      if (!playerOwnerService.redirectParallelSupport?.(target)) return false;
      context.drivers[playerServiceIndex] = playerSide;
    }

    const targetOwnerIndex = context.services.findIndex((service, index) => {
      if (service === playerOwnerService || service.getStatus().winner !== null) return false;
      const driven = context.drivers[index]!;
      if (driven === 'both') return false;
      return driven === 'attacker'
        ? service.getStatus().attackerId === targetId
        : service.getStatus().defenderId === targetId;
    });
    if (targetOwnerIndex >= 0)
      context.services[targetOwnerIndex]?.redirectParallelSupport?.(player);
    if (targetWasExternalSupporter) linkedOpponents.set(playerId, oldOpponent.setup.id);
    else linkedOpponents.delete(playerId);
    return true;
  };

  const prepareJoiningShip = (
    ship: NativeDuelShip,
    conflictKey: string | undefined,
    targetId: string | undefined
  ) => {
    let requestedTargetId = targetId;
    let link: { playerId: string; opponentId: string } | null = null;
    if (!requestedTargetId) return { targetId: requestedTargetId, link };
    const current = context.getEngagements();
    for (const [playerId, opponentId] of linkedOpponents) {
      const connected = engagementComponent(requestedTargetId, current);
      const opponentFaction = context.teams.get(opponentId);
      const entrantFaction = conflictKey ?? ship.team;
      if (
        connected.has(playerId) &&
        context.actorById.has(requestedTargetId) &&
        context.actorById.has(opponentId) &&
        opponentFaction &&
        (context.hostility(entrantFaction, opponentFaction) ||
          context.hostility(opponentFaction, entrantFaction))
      ) {
        requestedTargetId = opponentId;
        link = { playerId, opponentId };
        break;
      }
    }
    return { targetId: requestedTargetId, link };
  };

  const joinedShip = (
    link: { playerId: string; opponentId: string } | null,
    entrant: MutableCombatant
  ): void => {
    if (!link) return;
    const ownerIndex = context.services.findIndex((service, index) => {
      const status = service.getStatus();
      const driven = context.drivers[index]!;
      if (status.winner !== null || driven === 'both') return false;
      return driven === 'attacker'
        ? status.attackerId === link.opponentId
        : status.defenderId === link.opponentId;
    });
    const service = context.services[ownerIndex];
    if (service) {
      const side = service.getStatus().attackerId === link.opponentId ? 'attacker' : 'defender';
      service.redirectParallelActor?.(side, entrant);
    }
    linkedOpponents.delete(link.playerId);
  };

  const hostileTargets = (id: string): readonly string[] => {
    const source = context.actorById.get(id);
    if (!source || source.hullHp <= 0 || context.escaped.has(id)) return [];
    return context.actors
      .filter(
        (target) =>
          target !== source &&
          target.hullHp > 0 &&
          !context.escaped.has(target.setup.id) &&
          (isFleetHostile(source, target, context.teams, context.hostility) ||
            isFleetHostile(target, source, context.teams, context.hostility))
      )
      .map((target) => target.setup.id);
  };

  const getCombatOwner = (id: string) => {
    for (const [index, service] of context.services.entries()) {
      const driven = context.drivers[index]!;
      const status = service.getStatus();
      if (driven === 'both') {
        if (status.attackerId === id) return { service, side: 'attacker' as const };
        if (status.defenderId === id) return { service, side: 'defender' as const };
      } else if (driven === 'attacker' && status.attackerId === id) {
        return { service, side: driven };
      } else if (driven === 'defender' && status.defenderId === id) {
        return { service, side: driven };
      }
    }
    return null;
  };

  // eslint-disable-next-line complexity -- resolving the stored constellation requires several validity guards before atomically pairing drivers.
  const resolveFreedShips = (previous: readonly NativeFleetEngagement[]): void => {
    for (const [playerId, opponentId] of linkedOpponents) {
      const component = engagementComponent(playerId, previous);
      const player = context.actorById.get(playerId);
      const opponent = context.actorById.get(opponentId);
      if (!player || !opponent || player.hullHp <= 0 || opponent.hullHp <= 0) continue;
      for (const [candidateIndex, candidateService] of context.services.entries()) {
        const state = candidateService.getStatus();
        const candidateSide =
          context.drivers[candidateIndex] === 'both'
            ? state.winner
            : context.drivers[candidateIndex];
        if (state.outcomeReason !== 'destruction' && state.outcomeReason !== 'escape') continue;
        if (candidateSide !== 'attacker' && candidateSide !== 'defender') continue;
        const candidate = actor(candidateService, candidateSide);
        if (
          candidate.setup.id === playerId ||
          candidate.setup.id === opponentId ||
          !component.has(candidate.setup.id) ||
          candidate.hullHp <= 0 ||
          context.escaped.has(candidate.setup.id) ||
          !(
            isFleetHostile(candidate, opponent, context.teams, context.hostility) ||
            isFleetHostile(opponent, candidate, context.teams, context.hostility)
          )
        )
          continue;
        const opponentIndex = context.services.findIndex((service, index) => {
          const status = service.getStatus();
          const driven = context.drivers[index]!;
          return driven === 'attacker'
            ? status.attackerId === opponentId
            : driven === 'defender' && status.defenderId === opponentId;
        });
        const opponentService = context.services[opponentIndex];
        const opponentSide =
          opponentService?.getStatus().attackerId === opponentId ? 'attacker' : 'defender';
        if (
          opponentService?.redirectParallelActor?.(opponentSide, candidate) &&
          candidateService.redirectParallelActor?.(candidateSide, opponent)
        ) {
          context.drivers[opponentIndex] = opponentSide;
          context.drivers[candidateIndex] = candidateSide;
          linkedOpponents.delete(playerId);
          break;
        }
      }
    }
  };

  const restoreTargetsAfterLoss = (): void => {
    for (const [playerId, opponentId] of linkedOpponents) {
      const player = context.actorById.get(playerId);
      const opponent = context.actorById.get(opponentId);
      if (!player || !opponent || player.hullHp <= 0 || opponent.hullHp <= 0) continue;
      const ownerIndex = context.services.findIndex((service, index) => {
        const status = service.getStatus();
        if (
          status.winner !== null &&
          status.outcomeReason !== 'destruction' &&
          status.outcomeReason !== 'escape'
        )
          return false;
        const driven = context.drivers[index]!;
        if (driven === 'both' || (status.attackerId !== playerId && status.defenderId !== playerId))
          return false;
        const playerSide = status.attackerId === playerId ? 'attacker' : 'defender';
        return driven === playerSide;
      });
      if (ownerIndex < 0) continue;
      const service = context.services[ownerIndex]!;
      const driven = context.drivers[ownerIndex] as 'attacker' | 'defender';
      const currentTarget = actor(service, driven === 'attacker' ? 'defender' : 'attacker');
      if (currentTarget.hullHp > 0 && !context.escaped.has(currentTarget.setup.id)) continue;
      if (
        (isFleetHostile(player, opponent, context.teams, context.hostility) ||
          isFleetHostile(opponent, player, context.teams, context.hostility)) &&
        service.redirectParallelSupport?.(opponent)
      ) {
        const opponentIndex = context.services.findIndex((candidate, index) => {
          if (index === ownerIndex || context.drivers[index] === 'both') return false;
          const side = context.drivers[index]!;
          return side === 'attacker'
            ? candidate.getStatus().attackerId === opponentId
            : candidate.getStatus().defenderId === opponentId;
        });
        if (opponentIndex >= 0) context.services[opponentIndex]?.redirectParallelSupport?.(player);
        linkedOpponents.delete(playerId);
      }
    }
  };

  const settleLinks = (): void => {
    const active = context.getEngagements();
    for (const [playerId, opponentId] of linkedOpponents) {
      const player = context.actorById.get(playerId);
      const opponent = context.actorById.get(opponentId);
      if (
        !player ||
        !opponent ||
        player.hullHp <= 0 ||
        opponent.hullHp <= 0 ||
        context.escaped.has(playerId) ||
        context.escaped.has(opponentId)
      ) {
        linkedOpponents.delete(playerId);
        continue;
      }
      if (
        active.some(
          (link) =>
            link.role === 'duel' &&
            ((link.sourceId === playerId && link.targetId === opponentId) ||
              (link.sourceId === opponentId && link.targetId === playerId))
        )
      )
        linkedOpponents.delete(playerId);
    }
  };

  return {
    linkedOpponents,
    isRedLink,
    selectPlayerTarget,
    hostileTargets,
    getCombatOwner,
    prepareJoiningShip,
    joinedShip,
    resolveFreedShips,
    restoreTargetsAfterLoss,
    settleLinks,
  };
}
