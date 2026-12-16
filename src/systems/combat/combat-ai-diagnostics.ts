import { selectFireControlVolley, weaponCycleSeconds } from './combat-weapon-fire-control';
import { weaponCandidateBlockReason } from './combat-weapon-eligibility';
import { nativeWeaponDamage } from './combat-native-damage';
import { distance } from './strategic-combat-geometry';
import { analyzeCombatLog } from './combat-log-analysis';
import type { StrategicCombatService } from './strategic-combat-service-types';
import type {
  MutableCombatant,
  StrategicCombatArenaOptions,
  StrategicCombatSide,
} from './strategic-combat-types';

/** Evaluate the current native scheduler without advancing cooldowns, consuming RNG or firing. */
export function previewCombatFire(
  source: MutableCombatant,
  target: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  now: number,
  active = true
) {
  const globalBlock = !active
    ? 'engagement-ended'
    : source.hullHp <= 0
      ? 'source-destroyed'
      : target.hullHp <= 0
        ? 'target-destroyed'
        : source.powerFault
          ? 'power-fault'
          : null;
  const candidates = source.setup.weapons.map((component, index) => ({
    component,
    index,
    blocked: globalBlock ?? weaponCandidateBlockReason(source, target, component, index, arena),
  }));
  const volley = globalBlock
    ? []
    : selectFireControlVolley(
        source,
        target,
        candidates.filter((candidate) => candidate.blocked === null),
        now
      );
  return {
    sourceId: source.setup.id,
    targetId: target.setup.id,
    rangeMeters: distance(source.position, target.position),
    nextFireDecisionAt: source.nextFireDecisionAt ?? 0,
    lastFiredWeaponIndex: source.lastFiredWeaponIndex ?? null,
    globalBlock,
    selectedVolley: volley,
    weapons: candidates.map(({ component, index, blocked }) => ({
      index,
      id: component.id,
      name: component.name,
      blocked,
      selected: volley.includes(index),
      cooldownRemaining: source.cooldowns[index] ?? 0,
      effectiveCooldown: component.weapon
        ? weaponCycleSeconds(component.weapon, source.setup.cycleTimeMultiplier)
        : null,
      profile: component.weapon,
      nativeDamage: nativeWeaponDamage(component),
      telemetry: source.weaponTelemetry[index] ? { ...source.weaponTelemetry[index] } : null,
      schedulerStatus:
        blocked ??
        (volley.includes(index)
          ? 'selected'
          : (source.cooldowns[index] ?? 0) > 0.000001
            ? 'reloading'
            : now + 0.000001 < (source.nextFireDecisionAt ?? 0)
              ? 'waiting-ship-cadence'
              : 'held-by-volley-selection'),
    })),
  };
}

export interface DiagnosticOwner {
  readonly service: StrategicCombatService;
  readonly side: StrategicCombatSide;
}

export function previewOwners(owners: readonly DiagnosticOwner[], elapsed: number) {
  return owners.flatMap(({ service, side }) => {
    const source = service.getParallelActor?.(side);
    const target = service.getParallelActor?.(side === 'attacker' ? 'defender' : 'attacker');
    if (!source || !target) return [];
    return [
      previewCombatFire(
        source,
        target,
        service.getArena(),
        elapsed,
        service.getStatus().winner === null
      ),
    ];
  });
}

/** Read-only, detached information for test balancing; existing checkpoint/log authorities. */
export function completeCombatDiagnostics(services: readonly StrategicCombatService[]) {
  return services.map((service, index) => {
    const events = service.getCombatLog();
    return {
      serviceIndex: index,
      status: service.getStatus(),
      snapshot: service.getSnapshot(),
      checkpoint: service.exportCareerState(),
      events,
      analysis: analyzeCombatLog(events),
    };
  });
}
