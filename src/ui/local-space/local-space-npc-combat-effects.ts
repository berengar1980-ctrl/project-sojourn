import { updateParallelAutocannonBursts } from '../combat/parallel-native-duel-overlay';
import type { AutocannonVisualBurst } from '../combat/strategic-combat-renderer-types';
import { getShipDefinition } from '../../systems/ships';
import type { StrategicCombatSnapshot } from '../../systems/combat/strategic-combat-types';
import type { MapCamera } from '../map/map-camera';
import { drawCombatBeamVisual } from '../combat/combat-beam-visual';
import { drawCombatImpactBatch } from '../combat/combat-impact-visual-batch';
import {
  paintNativeAutocannonBursts,
  paintNativeMines,
  paintNativeProjectile,
} from '../combat/combat-native-weapon-painters';
import { LocalNpcImpactTimeline } from './local-npc-impact-timeline';
import { DistressDamageParticles } from '../salvage/distress-damage-particles';
import { drawShipDestruction } from '../combat/ship-destruction-visual';

const impactTimeline = new LocalNpcImpactTimeline();
const damageParticles = new Map<string, DistressDamageParticles>();
const destructionStarts = new Map<string, number>();
const autocannonBursts = new Map<string, Map<string, AutocannonVisualBurst>>();

function retainActiveEffects(active: ReadonlySet<string>): void {
  for (const key of damageParticles.keys()) if (!active.has(key)) damageParticles.delete(key);
  for (const key of destructionStarts.keys()) if (!active.has(key)) destructionStarts.delete(key);
  for (const key of autocannonBursts.keys()) if (!active.has(key)) autocannonBursts.delete(key);
}

/** A background NPC duel is rendered in the existing field scene without
 * invoking another combat renderer.
 * Weapon beams, projectile bodies and shield/hull hits reuse native PvP FX.
 */
export function drawLocalNpcCombatEffects(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  combats: readonly StrategicCombatSnapshot[],
  width: number,
  height: number
): void {
  const screen = (position: { readonly x: number; readonly y: number }) =>
    camera.worldToScreen(position, width, height);
  impactTimeline.retain(combats);
  const active = new Set<string>();
  for (const duel of combats) {
    const duelKey = duel.attacker.id + ':' + duel.defender.id;
    active.add(duelKey);
    for (const ship of [duel.attacker, duel.defender]) {
      active.add(ship.id);
      const fraction = ship.hullHp / Math.max(1, ship.hullMaxHp);
      // Some minimal combat snapshots omit hull data; they cannot emit damage FX.
      if (!Number.isFinite(fraction) || fraction > 0.85) continue;
      let effect = damageParticles.get(ship.id);
      if (!effect) {
        effect = new DistressDamageParticles();
        damageParticles.set(ship.id, effect);
      }
      effect.update(
        performance.now() / 1000,
        ship.position,
        ship.headingRadians,
        getShipDefinition(ship.shipId)?.nominalLengthMeters ?? 20,
        camera,
        context,
        width,
        height,
        fraction
      );
    }
    drawLocalDestruction(context, camera, duel, duelKey, screen);

    drawLocalImpacts(context, camera, duel, screen);
    // The simulation clock freezes after a winner; any last-frame beam or
    // tractor tether would otherwise remain permanently visible in the world.
    if (duel.winner !== null) continue;
    paintNativeMines(context, duel.mines ?? [], screen, camera.scale(1), duel.elapsedSeconds);
    for (const beam of duel.beams) {
      if (beam.ttlSeconds <= 0) continue;
      drawCombatBeamVisual(context, beam, screen(beam.origin), screen(beam.end), camera.scale(1));
    }
    let bursts = autocannonBursts.get(duelKey);
    if (!bursts) {
      bursts = new Map();
      autocannonBursts.set(duelKey, bursts);
    }
    updateParallelAutocannonBursts([duel], bursts, duel.elapsedSeconds);
    paintNativeAutocannonBursts(
      context,
      bursts.values(),
      screen,
      duel.elapsedSeconds,
      camera.scale(1)
    );
    for (const projectile of duel.projectiles) {
      if (projectile.kind === 'autocannon') continue;
      paintNativeProjectile(
        context,
        projectile,
        screen(projectile.position),
        screen(projectile.target),
        duel.elapsedSeconds,
        camera.scale(1)
      );
    }
  }
  retainActiveEffects(active);
}

function drawLocalImpacts(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  duel: StrategicCombatSnapshot,
  screen: (position: { readonly x: number; readonly y: number }) => { x: number; y: number }
): void {
  const now = performance.now() / 1000;
  const effects = impactTimeline.visible(duel, now);
  drawCombatImpactBatch(
    context,
    effects,
    impactTimeline.visualElapsed(duel, now),
    screen,
    (side) => {
      const ship = duel[side];
      return camera.scale(getShipDefinition(ship.shipId)?.nominalLengthMeters ?? 60) / 2;
    },
    (side) => screen(duel[side].position),
    (side) => duel[side]
  );
}

function drawLocalDestruction(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  duel: StrategicCombatSnapshot,
  duelKey: string,
  screen: (position: { readonly x: number; readonly y: number }) => { x: number; y: number }
): void {
  if (duel.winner === null) return;
  const now = performance.now() / 1000;
  if (!destructionStarts.has(duelKey)) destructionStarts.set(duelKey, now);
  const loser = duel.winner === 'attacker' ? duel.defender : duel.attacker;
  // Incomplete snapshots must not be interpreted as destroyed ships.
  if (!(loser.hullHp <= 0) || !loser.position) return;
  const point = screen(loser.position);
  const radius = camera.scale(getShipDefinition(loser.shipId)?.nominalLengthMeters ?? 20) * 0.55;
  drawShipDestruction(context, point.x, point.y, radius, now - destructionStarts.get(duelKey)!);
}
