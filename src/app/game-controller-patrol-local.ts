import type { SectorNpcState } from '../core/npc-types';
import type { WorldPoint } from '../core/world-types';
import type { LocalSpaceService } from '../systems/local-space';
import { createLocalSpaceService, generateMiningSpace } from '../systems/local-space';
import { planPointRoute } from '../systems/local-space/local-space-navigation';
import { getShipDefinition, resolveShipCombatMovementStats, resolveShipRuntimeSetup } from '../systems/ships';
import { PatrolInspectionScan } from '../systems/operations/patrol-inspection-scan';
import { scanPlayerPatrolCargo, settlePlayerPatrolCargo } from '../systems/economy/npc-smuggling-inspection';
import { economyResourceById, isIllegalResource } from '../data/economy/economy-resources';
import { createLocalSpaceViewModel, type LocalSpaceViewModel } from '../features/local-space/local-space-view-model';
import { LocalSpaceRenderer } from '../ui/local-space/local-space-renderer';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export interface PatrolLocalScene {
  tick(seconds: number): void;
  destroy(): void;
}

type Evidence = ReturnType<typeof scanPlayerPatrolCargo>;

function createFlight(c: ControllerRuntimeContext, npc: SectorNpcState) {
  const ship = c.state.activeShip;
  const setup = resolveShipRuntimeSetup(ship, {
    ...c.crew.runtimeOptions(ship),
    installed: c.loadouts.get(ship),
  });
  const performance = resolveShipCombatMovementStats(ship, setup.installed, setup.stationSkills.piloting);
  const targetShip = getShipDefinition(npc.shipId);
  if (!targetShip) return null;
  const instance = generateMiningSpace('patrol-inspection', 4217, undefined, 'empty');
  const target = { x: instance.width / 2 + 300, y: instance.height / 2 };
  instance.ship.position = { x: target.x - 600, y: target.y };
  const flight = createLocalSpaceService({
    instance,
    approachSpeed: performance.combatSpeed,
    flightPerformance: performance,
    hardpoints: ship.sprite.hardpoints,
    nominalLengthMeters: ship.nominalLengthMeters,
    mining: { enabled: false, cycleSeconds: 1 },
    systems: {
      shieldMaxHp: setup.shieldMaxHp,
      shieldModifier: setup.shieldModifier,
      hullMaxHp: setup.hullMaxHp,
      hullCurrentHp: c.shipOperations.snapshot(ship, setup.hullMaxHp).hullHp,
      scanAvailable: setup.scanAvailable,
      sensorModifier: setup.sensorModifier,
      sensorCrewSkill: setup.sensorCrewSkill,
      reactorOutput: setup.energy.output,
      reactorContinuousUsed: setup.energy.baseUsed,
      shieldRegenMultiplier: setup.crewEffects.engineering.shieldRegenMultiplier,
    },
  });
  const clearance = (ship.nominalLengthMeters + targetShip.nominalLengthMeters) / 2 + 45;
  return { flight, target, targetShip, setup, clearance };
}

function approach(flight: LocalSpaceService, target: WorldPoint, clearance: number): void {
  const position = flight.getSnapshot().instance.ship.position;
  const dx = position.x - target.x;
  const dy = position.y - target.y;
  const distance = Math.hypot(dx, dy) || 1;
  const point = {
    x: target.x + (dx / distance) * clearance,
    y: target.y + (dy / distance) * clearance,
  };
  if (distance <= clearance + 2) return;
  const route = planPointRoute(flight.getPointRouteOptions(point));
  flight.startNavigation(point, route.route);
}

function settle(c: ControllerRuntimeContext, npc: SectorNpcState, evidence: Evidence): string {
  if (
    c.economy.patrol.inspectionTarget() !== npc.id ||
    !c.economy.patrol.canInspect(npc.id)
  )
    return 'Kontrollauftrag nicht mehr gültig.';
  const result = settlePlayerPatrolCargo(npc, evidence, (id, amount) => {
    const pool = c.economy.simulation.pools[id];
    if (pool) pool.recordedLosses += amount;
  });
  const reward = c.economy.patrol.recordInspection(npc.id, result.finePaid);
  const detail =
    result.outcome === 'clear'
      ? 'Keine verbotene Fracht festgestellt.'
      : result.confiscated + ' t beschlagnahmt · Geldstrafe ' + result.finePaid + ' CR.';
  const message = detail + ' Prämie: ' + reward + ' CR.';
  c.systemLog.write('PATROUILLE > ' + npc.name + ' · ' + message);
  c.navigation.stopPursuit();
  return message;
}

function manifest(npc: SectorNpcState, evidence: Evidence): string {
  const legal = Object.entries(npc.cargo)
    .filter(([id, quantity]) => quantity > 0 && !isIllegalResource(id))
    .map(([id, quantity]) => (economyResourceById(id)?.name ?? id) + ': ' + quantity + ' t');
  const illegal = evidence.map(
    (entry) => 'VERBOTEN · ' + (economyResourceById(entry.id)?.name ?? entry.id) + ': ' + entry.qty + ' t'
  );
  return [...legal, ...illegal].join(' · ') || 'Keine Fracht erfasst.';
}

function createControls(root: HTMLElement, npc: SectorNpcState) {
  const shell = document.createElement('section');
  shell.className = 'local-space-shell patrol-local-shell';
  shell.setAttribute('aria-label', 'Lokale Schiffskontrolle');
  shell.innerHTML = '<canvas class="local-space-canvas" aria-label="Lokaler Kontrollraum"></canvas><aside class="patrol-local-controls"><h3>KONTROLLAUFTRAG // NAHBEREICH</h3><p data-target></p><p data-status></p><progress max="1" value="0"></progress><p data-manifest></p><button data-approach>BEIDREHEN UND ANNÄHERN</button><button data-scan disabled>NAHBEREICHSSCAN</button><button data-finish disabled>KONTROLLE ABSCHLIESSEN</button><button data-exit>ABBRECHEN / STERNKARTE</button></aside>';
  const query = <T extends HTMLElement>(selector: string) => shell.querySelector<T>(selector)!;
  query<HTMLElement>('[data-target]').textContent = npc.name;
  const previous = [...root.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
  const priorInert = previous.map((child) => child.inert);
  previous.forEach((child) => (child.inert = true));
  root.append(shell);
  return {
    shell,
    canvas: query<HTMLCanvasElement>('canvas'),
    status: query<HTMLElement>('[data-status]'),
    progress: query<HTMLProgressElement>('progress'),
    manifest: query<HTMLElement>('[data-manifest]'),
    scanButton: query<HTMLButtonElement>('[data-scan]'),
    finish: query<HTMLButtonElement>('[data-finish]'),
    exit: query<HTMLButtonElement>('[data-exit]'),
    approach: query<HTMLButtonElement>('[data-approach]'),
    restore: () => previous.forEach((child, i) => (child.inert = priorInert[i] ?? false)),
  };
}

function patrolView(
  c: ControllerRuntimeContext,
  npc: SectorNpcState,
  world: NonNullable<ReturnType<typeof createFlight>>,
  scan: PatrolInspectionScan
): LocalSpaceViewModel {
  const { flight, target, targetShip } = world;
  return {
    ...createLocalSpaceViewModel(flight.getSnapshot(), c.state.activeShip, 'FREIRAUM // KONTROLLE', [{
      id: npc.id,
      name: npc.name,
      position: target,
      headingRadians: 0,
      speed: 0,
      phase: 'scanning',
      targetAsteroidId: null,
      laserActive: false,
      nominalLengthMeters: targetShip.nominalLengthMeters,
      spriteUrl: targetShip.sprite.assetUrl,
      spriteAspectRatio: targetShip.sprite.widthPx / targetShip.sprite.heightPx,
      hardpoints: targetShip.sprite.hardpoints,
    }], npc.id),
    freeSpace: true,
    ...(scan.scanning() && {
      inspectionScan: { position: target, radius: targetShip.nominalLengthMeters / 2, progress: scan.progress() },
    }),
  };
}

/** Neutral local encounter: the strategic NPC and its actual cargo remain authoritative. */
export function createPatrolLocalScene(
  c: ControllerRuntimeContext,
  npc: SectorNpcState,
  onExit: () => void
): PatrolLocalScene | null {
  const world = createFlight(c, npc);
  if (!world) return null;
  const { flight, target, setup, clearance } = world;
  const scan = new PatrolInspectionScan(clearance + 45);
  const controls = createControls(c.root, npc);
  const renderer = new LocalSpaceRenderer(controls.canvas, patrolView(c, npc, world, scan));
  const observer = new ResizeObserver(() => renderer.resize());
  observer.observe(controls.canvas);
  controls.canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const rect = controls.canvas.getBoundingClientRect();
    renderer.zoomAt(event.deltaY, event.clientX - rect.left, event.clientY - rect.top);
  }, { passive: false });
  let requested = false;
  let evidence: Evidence | null = null;
  let settled = false;
  controls.approach.onclick = () => {
    requested = true;
    approach(flight, target, clearance);
  };
  controls.scanButton.onclick = () => {
    if (!requested || evidence || scan.scanning() || !setup.scanAvailable) return;
    if (Math.hypot(flight.getSnapshot().instance.ship.position.x - target.x, flight.getSnapshot().instance.ship.position.y - target.y) > scan.range) return;
    scan.start();
    controls.scanButton.disabled = true;
  };
  controls.finish.onclick = () => {
    if (!evidence || settled) return;
    settled = true;
    controls.status.textContent = settle(c, npc, evidence);
    controls.finish.disabled = true;
    controls.approach.disabled = true;
    controls.exit.textContent = 'ZUR STERNKARTE';
  };
  controls.exit.onclick = onExit;
  return {
    tick(seconds) {
      flight.tick(seconds);
      const position = flight.getSnapshot().instance.ship.position;
      const distance = Math.hypot(position.x - target.x, position.y - target.y);
      if (!settled) {
        if (scan.tick(seconds, position, target)) {
          evidence = scanPlayerPatrolCargo(npc, setup.sensorCrewSkill);
          controls.manifest.textContent = manifest(npc, evidence);
          controls.finish.textContent = evidence.length ? 'KONFISZIEREN UND ABRECHNEN' : 'FREIGEBEN UND ABRECHNEN';
        }
        controls.progress.value = scan.progress();
        controls.scanButton.disabled = !requested || distance > scan.range || !setup.scanAvailable || scan.scanning() || evidence !== null;
        controls.finish.disabled = evidence === null;
        controls.status.textContent = evidence
          ? 'Scan vollständig · Frachtprüfung abgeschlossen.'
          : Math.round(distance) + ' m · Scan ' + Math.round(scan.progress() * 100) + ' %';
      }
      renderer.update(patrolView(c, npc, world, scan));
    },
    destroy() {
      observer.disconnect();
      controls.restore();
      controls.shell.remove();
    },
  };
}
