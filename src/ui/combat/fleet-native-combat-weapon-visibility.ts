import { missedShotAbove } from '../../systems/combat/combat-miss-depth';
import type {
  CombatBeamSnapshot,
  CombatProjectileSnapshot,
  StrategicCombatSnapshot,
} from '../../systems/combat/strategic-combat-service';

export function drawVisibleCombatBeams(
  model: StrategicCombatSnapshot,
  above: boolean,
  drawBeam: (beam: CombatBeamSnapshot) => void
): void {
  if (model.winner !== null) return;
  for (const beam of model.beams) {
    if (beam.ttlSeconds <= 0) continue;
    if (Boolean(beam.missed && missedShotAbove(beam.id)) !== above) continue;
    drawBeam(beam);
  }
}

export function drawVisibleCombatProjectiles(
  model: StrategicCombatSnapshot,
  above: boolean,
  drawProjectile: (projectile: CombatProjectileSnapshot) => void
): void {
  if (model.winner !== null) return;
  for (const projectile of model.projectiles) {
    if (projectile.kind === 'autocannon') continue;
    if (Boolean(projectile.missed && missedShotAbove(projectile.id)) !== above) continue;
    drawProjectile(projectile);
  }
}
