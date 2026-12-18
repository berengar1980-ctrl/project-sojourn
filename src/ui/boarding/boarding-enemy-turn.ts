import type {
  BoardingEncounterSnapshot,
  BoardingHex,
  BoardingUnit,
} from '../../core/boarding-types';
import type { CrewBoardingEncounter } from '../../systems/boarding/crew-boarding-adapter';
import {
  boardingCanOpenDoor,
  boardingHexDistance,
  boardingInExtractionZone,
  boardingNavigationDistances,
} from '../../systems/boarding/boarding-geometry';

function nearestPlayer(enemy: BoardingUnit, players: readonly BoardingUnit[]): BoardingUnit | null {
  return (
    [...players].sort(
      (first, second) => boardingHexDistance(enemy, first) - boardingHexDistance(enemy, second)
    )[0] ?? null
  );
}

class BoardingEnemyTurn {
  constructor(private readonly tactical: CrewBoardingEncounter['tactical']) {}

  runEnemyTurn(): void {
    let snapshot = this.tactical.getSnapshot();
    if (snapshot.outcome !== 'active' || snapshot.activeTeam !== 'enemy') return;
    const enemyIds = snapshot.units
      .filter((unit) => unit.team === 'enemy' && unit.hp > 0 && !unit.withdrawn)
      .map((unit) => unit.id);

    for (const enemyId of enemyIds) {
      snapshot = this.tactical.getSnapshot();
      if (snapshot.outcome !== 'active') break;
      this.runEnemyUnit(enemyId, snapshot);
    }
    if (this.tactical.getSnapshot().outcome === 'active') this.tactical.endTurn();
  }

  private runEnemyUnit(enemyId: string, snapshot: BoardingEncounterSnapshot): void {
    const enemy = snapshot.units.find((unit) => {
      return unit.id === enemyId && unit.hp > 0 && !unit.withdrawn;
    });
    const players = snapshot.units.filter(
      (unit) => unit.team === 'player' && unit.hp > 0 && !unit.withdrawn
    );
    if (!enemy) return;
    if (snapshot.emergency && this.runEmergencyEnemy(enemy, snapshot, players)) return;
    if (this.enemyWantsRetreat(snapshot)) {
      this.evacuateEnemy(enemy, snapshot);
      return;
    }
    const target = nearestPlayer(enemy, players);
    if (!target) return;

    const range = boardingHexDistance(enemy, target);
    if (range === 1 && this.tactical.melee(enemy.id, target.id)) return;
    if (range <= enemy.weapon.range && this.enemyFire(enemy, target)) return;

    const adjacentDoor = snapshot.map.doors.find((door) => {
      return boardingCanOpenDoor(snapshot.map, snapshot.doorStates, enemy, door);
    });
    if (adjacentDoor) this.tactical.openDoor(enemy.id, adjacentDoor.id);
    this.moveEnemyToward(enemy, target);
    this.attackAfterEnemyMove(enemy.id, target.id);
    const after = this.tactical.getSnapshot();
    const unit = after.units.find((entry) => entry.id === enemy.id);
    if (unit && unit.hp > 0 && unit.ap >= 2 && !unit.combatUsed) {
      this.tactical.overwatch(unit.id, target);
    }
  }

  private runEmergencyEnemy(
    enemy: BoardingUnit,
    snapshot: BoardingEncounterSnapshot,
    players: readonly BoardingUnit[]
  ): boolean {
    const mission = snapshot.emergency;
    if (!mission) return false;
    const carrying = mission.loot.some((item) => item.holderId === enemy.id);
    const entry = snapshot.map.enemyEntry;
    const distance = entry
      ? (boardingNavigationDistances(snapshot.map, entry)[enemy.q + ',' + enemy.r] ?? 10)
      : 10;
    if (carrying || mission.roundLimit - snapshot.round < Math.ceil(distance / 3) + 2) {
      this.evacuateEnemy(enemy, snapshot);
      return true;
    }
    const target = nearestPlayer(enemy, players);
    if (target && boardingHexDistance(enemy, target) <= 2) return false;
    const item = mission.loot
      .filter((loot) => !loot.holderId && !loot.secured)
      .sort((a, b) => boardingHexDistance(enemy, a) - boardingHexDistance(enemy, b))[0];
    if (!item) {
      this.evacuateEnemy(enemy, snapshot);
      return true;
    }
    if (this.tactical.recoverLoot(enemy.id, item.id)) return true;
    const door = snapshot.map.doors.find((candidate) =>
      boardingCanOpenDoor(snapshot.map, snapshot.doorStates, enemy, candidate)
    );
    if (door) this.tactical.openDoor(enemy.id, door.id);
    this.moveEnemyToward(enemy, item);
    this.tactical.recoverLoot(enemy.id, item.id);
    return true;
  }

  private enemyWantsRetreat(snapshot: BoardingEncounterSnapshot): boolean {
    if (snapshot.allowRetreat || !snapshot.map.extraction || !snapshot.map.enemyEntry) return false;
    const crew = snapshot.units.filter((unit) => unit.team === 'enemy');
    const active = crew.filter((unit) => unit.hp > 0 && !unit.withdrawn);
    const hp = active.reduce((sum, unit) => sum + unit.hp, 0);
    const maximum = crew.reduce((sum, unit) => sum + unit.maxHp, 0);
    const opponents = snapshot.units.filter((unit) => unit.team === 'player' && unit.hp > 0);
    return (
      crew.some((unit) => unit.withdrawn) ||
      hp <= maximum * 0.45 ||
      (active.length === 1 && opponents.length >= 3)
    );
  }

  private evacuateEnemy(enemy: BoardingUnit, snapshot: BoardingEncounterSnapshot): void {
    const entry = snapshot.map.enemyEntry;
    if (!entry) return;
    if (boardingInExtractionZone(snapshot.map, enemy, 'enemy')) {
      this.tactical.retreat(enemy.id);
      return;
    }
    const door = snapshot.map.doors.find((candidate) => {
      return boardingCanOpenDoor(snapshot.map, snapshot.doorStates, enemy, candidate);
    });
    if (door) this.tactical.openDoor(enemy.id, door.id);
    this.moveEnemyToward(enemy, entry);
    this.tactical.retreat(enemy.id);
  }

  private enemyFire(enemy: BoardingUnit, target: BoardingUnit): boolean {
    if (enemy.weapon.canSuppress && target.holdingCover) {
      if (this.tactical.suppress(enemy.id, target.id)) return true;
    }
    return this.tactical.shoot(enemy.id, target.id) !== null;
  }

  private moveEnemyToward(enemy: BoardingUnit, target: BoardingHex): void {
    const reachable = this.tactical.reachable(enemy.id);
    const map = this.tactical.getSnapshot().map;
    const distances = map.deckWalls ? boardingNavigationDistances(map, target) : null;
    const step = Object.entries(reachable)
      .filter(([, cost]) => cost > 0)
      .map(([key, cost]) => {
        const [rawQ, rawR] = key.split(',').map(Number);
        const q = rawQ ?? 0;
        const r = rawR ?? 0;
        return {
          q,
          r,
          cost,
          distance: distances?.[key] ?? boardingHexDistance({ q, r }, target),
        };
      })
      .sort((a, b) => a.distance - b.distance || b.cost - a.cost)[0];
    if (step) this.tactical.move(enemy.id, { q: step.q, r: step.r });
  }

  private attackAfterEnemyMove(enemyId: string, targetId: string): void {
    const snapshot = this.tactical.getSnapshot();
    const enemy = snapshot.units.find((unit) => unit.id === enemyId && unit.hp > 0);
    const target = snapshot.units.find((unit) => {
      return unit.id === targetId && unit.hp > 0 && !unit.withdrawn;
    });
    if (!enemy || !target) return;
    const range = boardingHexDistance(enemy, target);
    if (range === 1) this.tactical.melee(enemy.id, target.id);
    else if (range <= enemy.weapon.range) this.enemyFire(enemy, target);
  }
}

export function runBoardingEnemyTurn(tactical: CrewBoardingEncounter['tactical']): void {
  new BoardingEnemyTurn(tactical).runEnemyTurn();
}
