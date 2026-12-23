import type { LocalAsteroid, LocalSpaceInstance } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import type { ShipFlightPerformance } from '../../core/ship-flight-physics';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import {
  advanceScanMeasurement,
  FIELD_SCAN_SECONDS,
  scanMeasurementProgress,
} from '../scanning/scanner-service';
import { runLongRangeAsteroidScan } from './local-space-scanning';
import { advanceFieldMiningFormation, miningInRange } from './local-space-mining-formation';
import {
  updateIdleStationKeeping,
  updateScanStationKeeping,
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
    private readonly performance?: ShipFlightPerformance,
    private readonly nominalLengthMeters = 80
  ) {}

  longProgress(): number | null {
    return this.longParameters ? scanMeasurementProgress(this.longElapsed) : null;
  }

  shortProgress(scanning: boolean): number | null {
    return scanning ? scanMeasurementProgress(this.shortElapsed) : null;
  }

  beginLong(sensorModifier: number, crewSkill: number): void {
    if (this.longParameters) return;
    this.longElapsed = 0;
    this.longParameters = { sensorModifier, crewSkill };
  }

  advanceLong(seconds: number): void {
    if (!this.longParameters) return;
    const measurement = advanceScanMeasurement(this.longElapsed, seconds);
    this.longElapsed = measurement.elapsed;
    if (!measurement.complete) return;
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
    const measurement = advanceScanMeasurement(
      this.shortElapsed,
      Math.max(0, seconds),
      FIELD_SCAN_SECONDS,
      1e-8
    );
    this.shortElapsed = measurement.elapsed;
    if (!measurement.complete) return false;
    this.shortElapsed = FIELD_SCAN_SECONDS;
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
      shipFlightBounds(this.instance.width, this.instance.height),
      this.nominalLengthMeters
    );
  }

  advanceWorkShort(
    seconds: number,
    asteroid: LocalAsteroid,
    idle: IdleStationKeepingState,
    station: WorldPoint,
    stabilizing: boolean,
    holdOffset: WorldPoint | null,
    shieldRadiusX: number
  ): boolean {
    if (!holdOffset && !stabilizing) return this.advanceShort(seconds, asteroid, idle, station);
    advanceFieldMiningFormation(
      this.instance,
      asteroid,
      holdOffset,
      shieldRadiusX,
      seconds,
      this.performance
    );
    Object.assign(station, this.instance.ship.position);
    if (stabilizing || !miningInRange(this.instance.ship, asteroid)) return false;
    return this.measure(seconds, asteroid);
  }

  advanceShort(
    seconds: number,
    asteroid: LocalAsteroid,
    idle: IdleStationKeepingState,
    station: WorldPoint
  ): boolean {
    updateScanStationKeeping(
      idle,
      this.instance.ship,
      station,
      this.instance.seed,
      seconds,
      this.performance,
      shipFlightBounds(this.instance.width, this.instance.height)
    );
    return this.measure(seconds, asteroid);
  }

  private measure(seconds: number, asteroid: LocalAsteroid): boolean {
    if (!this.advanceShortTime(seconds)) return false;
    asteroid.scanLevel = 'analyzed';
    for (const deposit of asteroid.deposits) deposit.identified = true;
    return true;
  }
}
