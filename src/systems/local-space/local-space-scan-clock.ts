import type { LocalAsteroid, LocalSpaceInstance } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import type { ShipFlightPerformance } from '../../core/ship-flight-physics';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import { runLongRangeAsteroidScan } from './local-space-scanning';
import {
  updateIdleStationKeeping,
  type IdleStationKeepingState,
} from './local-space-station-keeping';

/** Own the local long- and short-range sensor clocks independently from navigation. */
export class LocalSpaceScanClock {
  private longElapsed = 0;
  private shortElapsed = 0;
  private longParameters: { readonly sensorModifier: number; readonly crewSkill: number } | null =
    null;

  constructor(
    private readonly instance: LocalSpaceInstance,
    private readonly performance?: ShipFlightPerformance
  ) {}

  longProgress(): number | null {
    return this.longParameters ? Math.min(1, this.longElapsed / 5) : null;
  }

  shortProgress(scanning: boolean): number | null {
    return scanning ? Math.min(1, this.shortElapsed / 5) : null;
  }

  beginLong(sensorModifier: number, crewSkill: number): void {
    if (this.longParameters) return;
    this.longElapsed = 0;
    this.longParameters = { sensorModifier, crewSkill };
  }

  advanceLong(seconds: number): void {
    if (!this.longParameters) return;
    this.longElapsed += seconds;
    if (this.longElapsed < 5) return;
    runLongRangeAsteroidScan(
      this.instance,
      this.longParameters.sensorModifier,
      this.longParameters.crewSkill
    );
    this.longElapsed = 0;
    this.longParameters = null;
  }

  resetShort(): void {
    this.shortElapsed = 0;
  }

  /** One short-range measurement clock for stationary and moving scan targets. */
  advanceShortTime(seconds: number, inRange = true): boolean {
    if (!inRange) {
      this.resetShort();
      return false;
    }
    this.shortElapsed += Math.max(0, seconds);
    if (this.shortElapsed < 5 - 1e-8) return false;
    this.shortElapsed = 5;
    return true;
  }

  keepStation(seconds: number, idle: IdleStationKeepingState, station: WorldPoint): void {
    updateIdleStationKeeping(
      idle,
      this.instance.ship,
      station,
      this.instance.seed,
      seconds,
      this.performance,
      shipFlightBounds(this.instance.width, this.instance.height)
    );
  }

  advanceShort(
    seconds: number,
    asteroid: LocalAsteroid,
    idle: IdleStationKeepingState,
    station: WorldPoint
  ): boolean {
    const complete = this.advanceShortTime(seconds);
    updateIdleStationKeeping(
      idle,
      this.instance.ship,
      station,
      this.instance.seed,
      seconds,
      this.performance,
      shipFlightBounds(this.instance.width, this.instance.height)
    );
    if (!complete) return false;
    asteroid.scanLevel = 'analyzed';
    for (const deposit of asteroid.deposits) deposit.identified = true;
    return true;
  }
}
