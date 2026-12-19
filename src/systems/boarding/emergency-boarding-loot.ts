import type {
  BoardingMapDefinition,
  BoardingUnit,
  EmergencyBoardingMission,
  EmergencyBoardingSnapshot,
  EmergencyLoot,
} from '../../core/boarding-types';
import {
  boardingHexDistance,
  boardingHasLineOfSight,
  boardingNavigationDistances,
  boardingHexBlocked,
} from './boarding-geometry';

/** In-flight tactical loot only. The career save is blocked while boarding. */
export class EmergencyBoardingLoot {
  private loot: EmergencyLoot[];
  private collapseVictims: string[] = [];

  constructor(private readonly mission: EmergencyBoardingMission) {
    this.loot = mission.loot.map((item) => ({ ...item }));
  }

  /** Raiders have already entered the wreck; use the existing deck navigation graph. */
  positionRaiders(
    map: BoardingMapDefinition,
    doors: Readonly<Record<string, boolean>>,
    units: BoardingUnit[]
  ): void {
    if (!map.enemyEntry) return;
    const distances = boardingNavigationDistances(map, map.enemyEntry);
    const candidates = Object.entries(distances)
      .filter(([, distance]) => distance >= 5 && distance <= 10)
      .map(([key, distance]) => {
        const [q = 0, r = 0] = key.split(',').map(Number);
        return { q, r, distance };
      })
      .filter((hex) => !boardingHexBlocked(map, doors, hex.q, hex.r))
      .sort((a, b) => b.distance - a.distance);
    for (const raider of units.filter((unit) => unit.team === 'enemy')) {
      const spot = candidates.find(
        (candidate) => !units.some((unit) => unit.q === candidate.q && unit.r === candidate.r)
      );
      if (!spot) continue;
      raider.q = spot.q;
      raider.r = spot.r;
    }
  }

  snapshot(units: readonly BoardingUnit[]): EmergencyBoardingSnapshot {
    const loot = this.loot.map((item) => this.visibleItem(item, units));
    const reserved = loot.reduce((sum, item) => {
      const holder = units.find((unit) => unit.id === item.holderId);
      return sum + (item.secured || holder?.team === 'player' ? item.cargoTons : 0);
    }, 0);
    return {
      cargoFree: Math.max(0, this.mission.cargoFree - reserved),
      roundLimit: this.mission.roundLimit,
      collapseVictims: [...this.collapseVictims],
      loot,
    };
  }

  private visibleItem(item: EmergencyLoot, units: readonly BoardingUnit[]): EmergencyLoot {
    const holder = units.find((unit) => unit.id === item.holderId);
    if (!holder) return { ...item };
    const position = { q: holder.q, r: holder.r };
    if (holder.hp > 0) return { ...item, ...position };
    const { holderId: _holder, ...dropped } = item;
    return { ...dropped, ...position };
  }

  recover(
    unit: BoardingUnit,
    id: string,
    units: readonly BoardingUnit[],
    map: BoardingMapDefinition,
    doors: Readonly<Record<string, boolean>>
  ): boolean {
    const snapshot = this.snapshot(units);
    const item = snapshot.loot.find((candidate) => candidate.id === id);
    if (!item || item.secured || item.holderId || unit.ap < 1) return false;
    if (boardingHexDistance(unit, item) > 1 || !boardingHasLineOfSight(map, doors, unit, item))
      return false;
    if (this.loot.some((candidate) => candidate.holderId === unit.id)) return false;
    if (unit.team === 'player' && item.cargoTons > snapshot.cargoFree) return false;
    unit.ap -= 1;
    this.loot = this.loot.map((candidate) =>
      candidate.id === id ? { ...item, holderId: unit.id } : candidate
    );
    return true;
  }

  unload(unit: BoardingUnit): boolean {
    const item = this.loot.find((candidate) => candidate.holderId === unit.id);
    if (!item || unit.ap < 1) return false;
    unit.ap -= 1;
    this.loot = this.loot.map((candidate) => {
      if (candidate.id !== item.id) return candidate;
      const { holderId: _holder, ...rest } = item;
      return { ...rest, secured: true };
    });
    return true;
  }

  collapse(units: readonly BoardingUnit[]): void {
    this.collapseVictims = units
      .filter((unit) => unit.hp > 0 && !unit.withdrawn)
      .map((unit) => unit.id);
  }
}
