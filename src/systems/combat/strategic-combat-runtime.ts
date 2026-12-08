import type { ShipWeaponFamily } from '../../core/ship-types';
import { WEAPON_VISUALS } from '../../core/weapon-visual-profiles';
import { contactToLocal } from '../../core/combat-contact-anchor';

import type {
  StrategicCombatRuntime,
  StrategicCombatSide,
  MutableCombatant,
  CombatImpactLayer,
  CombatPoint,
  CombatBeamKind,
  CombatImpactSnapshot,
} from './strategic-combat-types';

export function runtimeCombatant(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide
): MutableCombatant {
  return side === 'attacker' ? runtime.attacker : runtime.defender;
}

export function runtimeEnemy(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide
): MutableCombatant {
  return side === 'attacker' ? runtime.defender : runtime.attacker;
}

/** Keep the launch even when its projectile expires before a presentation frame. */
export function recordRuntimeWeaponLaunch(
  runtime: StrategicCombatRuntime,
  family: ShipWeaponFamily
): void {
  const launches = (runtime.recentWeaponLaunches ??= []);
  launches.push({
    serial: runtime.beamSerial + runtime.projectileSerial + 1,
    family,
    elapsedSeconds: runtime.elapsedSeconds,
  });
  if (launches.length > 64) launches.splice(0, launches.length - 64);
}

/** Preserve the legacy mine impact stream while retaining each audio event. */
export function recordRuntimeMineImpact(
  runtime: StrategicCombatRuntime,
  impact: CombatImpactSnapshot,
  mineKind: NonNullable<CombatImpactSnapshot['mineKind']>
): void {
  runtime.lastImpact = impact;
  const impacts = (runtime.recentMineImpacts ??= []);
  impacts.push({ ...impact, mineKind });
  if (impacts.length > 64) impacts.splice(0, impacts.length - 64);
}

/** Keep each physical hit in the shared combat event stream, including simultaneous mount hits. */
export function recordRuntimeImpact(
  runtime: StrategicCombatRuntime,
  impact: CombatImpactSnapshot,
  visualPoint = impact.position
): void {
  const target = runtime[impact.target];
  if (target && (impact.layer === 'shield' || impact.layer === 'hull')) {
    impact = { ...impact, targetLocal: contactToLocal(visualPoint, target) };
  }
  runtime.lastImpact = impact;
  // Some focused physics tests use minimal mock runtimes without a visual history.
  if (!runtime.recentImpacts) return;
  runtime.recentImpacts.push(impact);
  if (runtime.recentImpacts.length > 64) {
    runtime.recentImpacts.splice(0, runtime.recentImpacts.length - 64);
  }
}

export function noteRuntimeImpact(
  runtime: StrategicCombatRuntime,
  target: StrategicCombatSide,
  layer: CombatImpactLayer,
  damage: number,
  point: CombatPoint,
  weaponKind?: CombatBeamKind | 'plasma' | 'missile' | 'autocannon',
  weaponFamily?: ShipWeaponFamily
): void {
  runtime.impactSerial += 1;
  recordRuntimeImpact(runtime, {
    serial: runtime.impactSerial,
    target,
    layer,
    damage,
    position: { ...point },
    ...(weaponKind ? { weaponKind } : {}),
    ...(weaponFamily ? { weaponFamily } : {}),
  });
}

export function addRuntimeBeam(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  kind: CombatBeamKind,
  family: ShipWeaponFamily,
  origin: CombatPoint,
  end: CombatPoint,
  weaponIndex: number,
  missed = false,
  contact?: CombatPoint
): void {
  runtime.beamSerial += 1;
  const fallbackSeconds = kind === 'laser' ? 0.16 : 0.09;
  const maxTtlSeconds = WEAPON_VISUALS[family].beamSeconds ?? fallbackSeconds;
  const targetLocal =
    contact && !missed && family === 'ion_laser'
      ? contactToLocal(contact, runtimeEnemy(runtime, side))
      : undefined;
  runtime.beams.push({
    id: runtime.beamSerial,
    owner: side,
    kind,
    family,
    origin: { ...origin },
    end: { ...end },
    ...(targetLocal ? { targetLocal } : {}),
    weaponIndex,
    missed,
    ttlSeconds: maxTtlSeconds,
    maxTtlSeconds,
  });
}
