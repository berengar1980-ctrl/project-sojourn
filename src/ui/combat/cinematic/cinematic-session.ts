import { manualFlightViewActive } from '../../flight/autopilot-control';
import type { StrategicCombatSnapshot } from '../../../systems/combat/strategic-combat-types';
import { getShipDefinition } from '../../../systems/ships';
import type { CombatCamera } from '../combat-camera';
import { CinematicDirector } from './cinematic-director';
import { CinematicReplay } from './cinematic-replay';
import { applyCinematicRotation } from './cinematic-controls';
import { collectShips, living } from './cinematic-events';
import {
  createCinematicOverlay,
  paintCinematicBars,
  type CinematicOverlay,
} from './cinematic-overlay';

/** Owns the presentation lifecycle for one native combat viewport. */
export class CinematicSession {
  private readonly director = new CinematicDirector();
  private readonly replay = new CinematicReplay();
  private overlay: CinematicOverlay | null = null;
  private duels: readonly StrategicCombatSnapshot[] = [];
  private hidden: ReadonlySet<string> = new Set();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: CombatCamera,
    private readonly redraw: () => void
  ) {}

  get active(): boolean {
    return this.director.active;
  }

  reset(): void {
    this.director.stop(this.camera);
    this.director.configure({ interval: 5.5, rotation: true, shipId: null });
    this.replay.reset();
    this.overlay?.dispose();
    this.overlay = null;
    this.duels = [];
    this.hidden = new Set();
  }

  sync(duels: readonly StrategicCombatSnapshot[], hidden: ReadonlySet<string>): void {
    this.duels = duels;
    this.hidden = hidden;
    this.overlay ??= createCinematicOverlay(
      this.canvas,
      () => this.toggle(),
      (settings) => {
        this.director.configure(settings);
        this.replay.reset(this.director.highlight);
      }
    );
    this.syncTargets();
  }

  private syncTargets(): void {
    if (!this.active) return;
    const ships = collectShips(this.duels);
    this.overlay?.updateShips(
      [...ships.values()]
        .filter((ship) => living(ship, this.hidden))
        .map(({ id, name }) => ({ id, name }))
    );
  }

  private toggle(): void {
    if (this.active) this.director.stop(this.camera);
    else {
      if (manualFlightViewActive(this.canvas.ownerDocument)) return;
      this.director.start(this.camera, performance.now() / 1000);
    }
    this.replay.reset();
    this.overlay?.setActive(this.active);
    this.syncTargets();
    this.redraw();
  }

  frame(width: number, height: number, now: number): void {
    if (!this.active) return;
    this.director.update(
      this.camera,
      this.duels,
      this.hidden,
      width,
      height,
      now,
      (shipId) => getShipDefinition(shipId)?.nominalLengthMeters ?? 60
    );
  }

  rotate(context: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.active) applyCinematicRotation(context, width, height, this.director.angle);
  }

  finish(context: CanvasRenderingContext2D, width: number, height: number, now: number): void {
    if (!this.active) return;
    paintCinematicBars(context, width, height);
    if (!this.director.replayEnabled) return;
    this.replay.draw(
      this.canvas,
      context,
      width,
      height,
      now,
      this.director.highlight,
      this.director.replayRate
    );
  }
}
