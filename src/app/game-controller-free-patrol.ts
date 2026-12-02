import type { SectorNpcState } from '../core/npc-types';
import { engagementRange } from '../systems/combat/npc-engagement-geometry';
import { getShipDefinition } from '../systems/ships';
import { createPatrolLocalScene, type PatrolLocalScene } from './game-controller-patrol-local';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

const localScenes = new WeakMap<ControllerRuntimeContext, PatrolLocalScene>();

function eligible(c: ControllerRuntimeContext, npc: SectorNpcState): boolean {
  return (
    !npc.pirate &&
    ['freighter', 'miner', 'salvager'].includes(npc.job) &&
    npc.hullHp > 0 &&
    !npc.combatMovement &&
    npc.retiredUntilDay === undefined &&
    c.economy.patrol.canInspect(npc.id)
  );
}

function active(c: ControllerRuntimeContext): boolean {
  return (
    !c.finishFieldExercise &&
    !c.world.inForeignSystem() &&
    c.state.activeShip.role === 'patrol' &&
    c.economy.patrol.snapshot().mandate &&
    !c.engagements.activePlayerCombat()
  );
}

export function assignPatrolInspection(c: ControllerRuntimeContext): boolean {
  if (!active(c) || c.state.mode !== 'port' || c.economy.patrol.inspectionTarget()) return false;
  const origin = c.navigation.getSnapshot().currentPosition;
  const candidate = c.economy.sectorNpcs.npcs
    .filter((npc) => eligible(c, npc))
    .map((npc) => {
      const point = c.economy.sectorNpcs.livePosition(npc);
      return { npc, distance: Math.hypot(point.x - origin.x, point.y - origin.y) };
    })
    .sort((a, b) => a.distance - b.distance)[0];
  if (!candidate || !c.economy.patrol.acceptInspection(candidate.npc.id)) return false;
  c.systemLog.write('SICHERHEITSZENTRALE > KONTROLLAUFTRAG · ' + candidate.npc.name);
  return true;
}

export function interceptPatrolInspection(c: ControllerRuntimeContext, id: string): boolean {
  if (!active(c) || c.state.mode !== 'star-map' || c.economy.patrol.inspectionTarget() !== id)
    return false;
  const npc = c.economy.sectorNpcs.npcs.find((entry) => entry.id === id);
  if (!npc || !eligible(c, npc)) return false;
  if (c.shipOperations.snapshot(c.state.activeShip, 1).fuel <= 0) return false;
  const position = c.economy.sectorNpcs.livePosition(npc);
  c.fuelJourney.cancel();
  c.navigation.startPursuit(id, position);
  c.systemLog.write('PATROUILLE > ABFANGKURS · ' + npc.name);
  return true;
}

export function destroyFreePatrol(c: ControllerRuntimeContext): void {
  localScenes.get(c)?.destroy();
  localScenes.delete(c);
}

export function tickPatrolLocal(c: ControllerRuntimeContext, seconds: number): boolean {
  const scene = localScenes.get(c);
  if (!scene) return false;
  scene.tick(seconds);
  return true;
}

/** A neutral inspection uses navigation pursuit, never the combat attack command. */
export function tickFreePatrol(c: ControllerRuntimeContext): void {
  if (!active(c) || c.state.mode !== 'star-map' || localScenes.has(c)) return;
  const id = c.economy.patrol.inspectionTarget();
  if (!id) return;
  const npc = c.economy.sectorNpcs.npcs.find((entry) => entry.id === id);
  const nav = c.navigation.getSnapshot();
  if (!npc || !eligible(c, npc)) {
    if (nav.pursuitTargetId === id) c.navigation.stopPursuit();
    c.economy.patrol.cancelInspection();
    c.systemLog.write('PATROUILLE > KONTROLLZIEL NICHT MEHR VERFÜGBAR');
    return;
  }
  if (nav.pursuitTargetId !== id) return;
  const target = c.economy.sectorNpcs.livePosition(npc);
  const definition = getShipDefinition(npc.shipId);
  if (!definition) return;
  if (
    Math.hypot(target.x - nav.currentPosition.x, target.y - nav.currentPosition.y) >
    engagementRange(c.state.activeShip, definition)
  )
    return;
  if (c.economy.smuggling.state.inspection || c.root.querySelector('dialog[open], .legal-demand-overlay')) return;
  const scene = createPatrolLocalScene(c, npc, () => {
    destroyFreePatrol(c);
    c.navigation.stopPursuit();
    c.economy.patrol.cancelInspection();
  });
  if (scene) localScenes.set(c, scene);
}
