import { mineFieldContact } from './mine-field-contact';
import type {
  MutableCombatant,
  PendingVolley,
  StrategicCombatObstacle,
  StrategicCombatRuntime,
} from './strategic-combat-types';
import { advanceRuntimeProjectiles } from './strategic-combat-weapons';
import { advanceRuntimeMines } from './strategic-combat-mines';
import { advanceThrownBodies, releaseHeldRock } from './combat-tractor-asteroid-throw';
import { runtimeEnemy, recordRuntimeImpact } from './strategic-combat-runtime';
import { recordCombatLog } from './strategic-combat-telemetry';

export interface OrdnanceFrame {
  actors: ReadonlyMap<string, MutableCombatant>;
  escaped: ReadonlySet<string>;
  hostile: (source: string, target: string) => boolean;
  obstacles: (source: string, target: string) => readonly StrategicCombatObstacle[];
  elapsed: number;
  dt: number;
}

function occupied(group: PendingVolley) {
  return group.projectiles.length + group.mines.length + group.thrownAsteroids.length > 0;
}

// Move, never clone, the physical objects before mutable duel slots are reused.
// Held objects return to the field. Only released throws are independent flights.
export function retainOrdnance(runtime: StrategicCombatRuntime) {
  if (!runtime.projectiles.length && !runtime.mines.length && !runtime.thrownAsteroids.length)
    return;
  for (const rock of runtime.thrownAsteroids)
    if (rock.phase !== 'flight') releaseHeldRock(runtime, rock);
  for (const owner of ['attacker', 'defender'] as const) {
    const target = runtimeEnemy(runtime, owner);
    const group: PendingVolley = {
      owner,
      sourceId: runtime[owner].setup.id,
      targetId: target.setup.id,
      aim: { ...target.position },
      projectiles: runtime.projectiles.filter((p) => p.owner === owner),
      mines: runtime.mines.filter((m) => m.owner === owner),
      thrownAsteroids: runtime.thrownAsteroids.filter(
        (r) => r.phase === 'flight' && r.owner === owner
      ),
    };
    if (occupied(group)) (runtime.pending ??= []).push(group);
  }
  runtime.projectiles.length = 0;
  runtime.mines.length = 0;
  runtime.thrownAsteroids.length = 0;
}

function live(frame: OrdnanceFrame, ship: MutableCombatant) {
  return ship.hullHp > 0 && !frame.escaped.has(ship.setup.id);
}

function advanceGroup(runtime: StrategicCombatRuntime, group: PendingVolley, frame: OrdnanceFrame) {
  const source = frame.actors.get(group.sourceId);
  const target = frame.actors.get(group.targetId);
  if (!source || !target) return;
  const available = live(frame, target);
  if (available) group.aim = { ...target.position };
  const enemy = available ? target : { ...target, hullHp: 0, position: group.aim };
  const attacker = group.owner === 'attacker' ? source : enemy;
  const defender = group.owner === 'attacker' ? enemy : source;
  // The native damage functions operate on the original actors. Only ordnance
  // advances here; no second movement, weapon cooldown or world integration.
  const context: StrategicCombatRuntime = {
    ...runtime,
    attacker,
    defender,
    arena: { ...runtime.arena, obstacles: frame.obstacles(group.sourceId, group.targetId) },
    projectiles: group.projectiles,
    mines: group.mines,
    thrownAsteroids: group.thrownAsteroids,
    combatLog: [],
    recentImpacts: [],
    lastImpact: null,
    elapsedSeconds: frame.elapsed,
  };
  advanceThrownBodies(context, frame.dt);
  advanceRuntimeProjectiles(context, frame.dt);
  if (available && target.hullHp > 0) advanceRuntimeMines(context, frame.dt);
  else rearmMines(context, group, frame);
  runtime.impactSerial = context.impactSerial;
  const ids = { sourceShipId: group.sourceId, targetShipId: group.targetId };
  for (const hit of context.recentImpacts) {
    const event = { ...hit, ...ids };
    delete event.targetLocal;
    recordRuntimeImpact(runtime, event);
    if (!hit.mineBlast && hit.source !== 'tractor_asteroid')
      recordCombatLog(
        runtime,
        hit.target,
        'impact',
        hit.layer + ' · ' + Math.round(hit.damage) + ' HP',
        ids,
        frame.elapsed
      );
  }
  for (const entry of context.combatLog) runtime.combatLog.push({ ...entry, ...ids });
  if (context.lastImpact) {
    runtime.lastLoggedImpact = runtime.impactSerial;
    if (!runtime.winner) runtime.lastEvent = context.lastEvent;
  }
}

// Without a living target a mine waits in place until a hostile enters its
// trigger radius. Do not grant fresh fuel or steer it towards an ally.
function rearmMines(runtime: StrategicCombatRuntime, group: PendingVolley, frame: OrdnanceFrame) {
  for (const mine of [...group.mines]) {
    mine.armedSeconds = Math.max(0, mine.armedSeconds - frame.dt);
    if (mineFieldContact(runtime, mine, mine.position, frame.dt)) {
      group.mines.splice(group.mines.indexOf(mine), 1);
      continue;
    }
    delete mine.homingHeading;
    delete mine.homingSpeed;
    if (mine.armedSeconds > 0) continue;
    let next: MutableCombatant | undefined;
    let range = mine.definition.triggerRadiusMeters;
    for (const actor of frame.actors.values()) {
      if (
        !live(frame, actor) ||
        actor.setup.id === group.sourceId ||
        !frame.hostile(group.sourceId, actor.setup.id)
      )
        continue;
      const distance = Math.hypot(
        mine.position.x - actor.position.x,
        mine.position.y - actor.position.y
      );
      if (distance > range) continue;
      range = distance;
      next = actor;
    }
    if (!next) continue;
    group.mines.splice(group.mines.indexOf(mine), 1);
    runtime.pending!.push({
      ...group,
      targetId: next.setup.id,
      aim: { ...next.position },
      mines: [mine],
      projectiles: [],
      thrownAsteroids: [],
    });
  }
}

export function advancePendingOrdnance(runtime: StrategicCombatRuntime, frame: OrdnanceFrame) {
  if (
    runtime.winner ||
    frame.escaped.has(runtime.attacker.setup.id) ||
    frame.escaped.has(runtime.defender.setup.id)
  )
    retainOrdnance(runtime);
  if (!runtime.pending?.length) return;
  const groups = runtime.pending;
  // Newly armed contacts start pursuit next frame.
  const count = groups.length;
  for (let i = 0; i < count; i++) advanceGroup(runtime, groups[i]!, frame);
  runtime.pending = groups.filter(occupied);
}
