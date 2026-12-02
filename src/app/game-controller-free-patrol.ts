import type { SectorNpcState } from '../core/npc-types';
import { sectorSensorContactInfo } from '../systems/scanning/sensor-contact-service';
import { resolveShipRuntimeSetup } from '../systems/ships';
import { resolvePlayerPatrolInspection } from '../systems/economy/npc-smuggling-inspection';
import { createLegalDemandPanel, type LegalDemandPanel } from '../ui/legal/legal-demand-panel';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

interface PatrolRuntime {
  elapsed: number;
  ignored: Set<string>;
  panel: LegalDemandPanel | null;
}

const patrols = new WeakMap<ControllerRuntimeContext, PatrolRuntime>();

export function hasFreePatrolContact(c: ControllerRuntimeContext): boolean {
  return Boolean(patrols.get(c)?.panel);
}

export function destroyFreePatrol(c: ControllerRuntimeContext): void {
  patrols.get(c)?.panel?.destroy();
  patrols.delete(c);
}

function active(c: ControllerRuntimeContext): boolean {
  return (
    !c.finishFieldExercise &&
    !c.world.inForeignSystem() &&
    c.state.mode === 'star-map' &&
    c.state.activeShip.role === 'patrol' &&
    c.economy.patrol.snapshot().mandate &&
    !c.engagements.activePlayerCombat()
  );
}

function eligible(c: ControllerRuntimeContext, npc: SectorNpcState): boolean {
  return (
    !npc.pirate &&
    ['freighter', 'miner', 'salvager', 'patrol'].includes(npc.job) &&
    npc.hullHp > 0 &&
    !npc.combatMovement &&
    npc.retiredUntilDay === undefined &&
    !npc.id.startsWith('security-drone:') &&
    c.economy.patrol.canInspect(npc.id)
  );
}

function inspect(c: ControllerRuntimeContext, npc: SectorNpcState, skill: number): void {
  if (!active(c) || !eligible(c, npc)) return;
  const result = resolvePlayerPatrolInspection(npc, skill, (id, amount) => {
    const pool = c.economy.simulation.pools[id];
    if (pool) pool.recordedLosses += amount;
  });
  const reward = c.economy.patrol.recordInspection(npc.id, result.finePaid);
  const detail =
    result.outcome === 'clear'
      ? 'Keine verbotene Fracht festgestellt.'
      : result.confiscated + ' t beschlagnahmt · Geldstrafe ' + result.finePaid + ' CR.';
  c.systemLog.write('PATROUILLE > ' + npc.name + ' · ' + detail + ' Prämie ' + reward + ' CR');
}

/** A free patrol scans real nearby traffic while following the normal navigation route. */
export function tickFreePatrol(c: ControllerRuntimeContext, seconds: number): void {
  if (!active(c)) return;
  const nav = c.navigation.getSnapshot();
  let runtime = patrols.get(c);
  if (!runtime) {
    runtime = { elapsed: 0, ignored: new Set(), panel: null };
    patrols.set(c, runtime);
  }
  if (runtime.panel) return;
  if (!nav.isTravelling || nav.isPursuing) {
    runtime.elapsed = 0;
    runtime.ignored.clear();
    return;
  }
  if (c.economy.smuggling.state.inspection || c.root.querySelector('dialog[open], .legal-demand-overlay'))
    return;
  runtime.elapsed += Math.max(0, seconds);
  if (runtime.elapsed < 4) return;
  runtime.elapsed = 0;
  const ship = c.state.activeShip;
  const setup = resolveShipRuntimeSetup(ship, {
    ...c.crew.runtimeOptions(ship),
    installed: c.loadouts.get(ship),
  });
  const candidate = c.economy.sectorNpcs.npcs
    .filter((npc) => eligible(c, npc) && !runtime.ignored.has(npc.id))
    .map((npc) => ({
      npc,
      contact: sectorSensorContactInfo({
        playerPosition: nav.currentPosition,
        targetPosition: c.economy.sectorNpcs.livePosition(npc),
        sensorSkill: setup.sensorCrewSkill,
        sensorModifier: setup.sensorModifier,
        civilianTransponder: false,
      }),
    }))
    .filter(({ contact }) => contact.visible && contact.distance <= 150)
    .sort((a, b) => a.contact.distance - b.contact.distance)[0];
  if (!candidate) return;
  const npc = candidate.npc;
  const suspicious = (npc.smugglingSuspicion ?? 0) >= 30;
  const state = runtime;
  state.panel = createLegalDemandPanel(
    c.root,
    'SICHERHEITSPATROUILLE · ' + npc.name,
    suspicious
      ? 'Frachtanomalie gemeldet. Kontakt in Nahbereich. Kontrolle durchführen?'
      : 'Ziviler Transponder im Nahbereich. Routinekontrolle durchführen?',
    true,
    (decision) => {
      state.panel = null;
      state.ignored.add(npc.id);
      if (decision === 'pay') inspect(c, npc, setup.sensorCrewSkill);
      else c.systemLog.write('PATROUILLE > ' + npc.name + ' · Kontakt ignoriert.');
    },
    { accept: 'FRACHT SCANNEN', refuse: 'KURS FORTSETZEN' }
  );
}
