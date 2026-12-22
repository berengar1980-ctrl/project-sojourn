import type { CustomsChaseProgress, SectorNpcState } from '../../core/npc-types';
import type { ChaseRecord, EngagementRuntime } from './star-map-engagement-runtime-types';
import type { StarMapEngagementService } from './star-map-engagement-contract';
import { npcChaseReady } from './star-map-npc-chases';
import { distance } from './npc-engagement-geometry';

const PLAYER_ID = 'player';

function engagementNpc(runtime: EngagementRuntime, id: string): SectorNpcState | null {
  return runtime.options.sectorNpcs.npcs.find((npc) => npc.id === id) ?? null;
}

function resumeNpcCustoms(
  runtime: EngagementRuntime,
  patrol: SectorNpcState,
  target: SectorNpcState,
  customs: NonNullable<ChaseRecord['customs']>,
  progress?: CustomsChaseProgress
): boolean {
  const a = patrol.combatMovement;
  const b = target.combatMovement;
  if (
    !progress ||
    !a ||
    !b ||
    a.mode !== 'pursue' ||
    a.targetKind !== 'npc' ||
    b.targetKind !== 'npc' ||
    a.targetId !== target.id ||
    b.targetId !== patrol.id ||
    b.mode !== (customs.resist ? 'pursue' : 'flee') ||
    runtime.npcChases.has(patrol.id)
  )
    return false;
  runtime.npcChases.set(patrol.id, {
    attackerId: patrol.id,
    targetId: target.id,
    initialDistance: progress.initialDistance,
    customsProgress: progress,
    customs,
  });
  return true;
}

export function customsEngagementActions(
  runtime: EngagementRuntime,
  startNpcAttack: (
    runtime: EngagementRuntime,
    attacker: SectorNpcState,
    defender: SectorNpcState,
    customs?: ChaseRecord['customs'],
    progress?: CustomsChaseProgress
  ) => boolean
): Pick<
  StarMapEngagementService,
  'customsPlayerPursuitActive' | 'pursueCustomsPlayer' | 'pursueCustomsNpc'
> {
  const options = runtime.options;
  return {
    customsPlayerPursuitActive: () => Boolean(runtime.piratePlayerChase?.playerCustoms),
    pursueCustomsPlayer: (patrolId, onFinished, progress, resume = false) => {
      const patrol = engagementNpc(runtime, patrolId);
      if (
        !patrol ||
        patrol.job !== 'patrol' ||
        patrol.pirate ||
        runtime.playerCombat ||
        runtime.playerChase ||
        runtime.piratePlayerChase ||
        !npcChaseReady(runtime, patrol)
      )
        return false;
      const playerPosition = options.navigation.getSnapshot().currentPosition;
      const initialDistance =
        resume && progress
          ? progress.initialDistance
          : distance(options.sectorNpcs.livePosition(patrol), playerPosition);
      if (resume) {
        const movement = patrol.combatMovement;
        if (
          !movement ||
          movement.mode !== 'pursue' ||
          movement.targetKind !== 'player' ||
          movement.targetId !== PLAYER_ID
        )
          return false;
      } else if (
        patrol.combatMovement ||
        !options.sectorNpcs.startPursuit(
          patrol,
          'player',
          PLAYER_ID,
          playerPosition,
          'Zoll-Abfangkurs'
        )
      )
        return false;
      if (progress) progress.initialDistance = initialDistance;
      runtime.piratePlayerChase = {
        ...(progress && { customsProgress: progress }),
        attackerId: patrol.id,
        targetId: PLAYER_ID,
        initialDistance,
        playerCustoms: onFinished,
      };
      options.log('ZOLL > PATROUILLE NIMMT VERFOLGUNG AUF');
      return true;
    },
    pursueCustomsNpc: (patrol, target, resist, onFinished, progress, resume = false) => {
      if (
        patrol.job !== 'patrol' ||
        !target.smuggler ||
        patrol.hullHp <= 0 ||
        target.hullHp <= 0 ||
        patrol.retiredUntilDay !== undefined ||
        target.retiredUntilDay !== undefined ||
        !npcChaseReady(runtime, patrol) ||
        options.fieldOwnsContact?.(patrol) ||
        options.fieldOwnsContact?.(target)
      )
        return false;
      if (resume)
        return resumeNpcCustoms(runtime, patrol, target, { resist, onFinished }, progress);
      if (patrol.combatMovement || target.combatMovement) return false;
      return startNpcAttack(runtime, patrol, target, { resist, onFinished }, progress);
    },
  };
}
