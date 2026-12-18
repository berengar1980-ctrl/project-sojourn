import type {
  BoardingAttackResult,
  BoardingPresentationEvent,
  BoardingEncounterSnapshot,
  BoardingHex,
  BoardingMapDefinition,
  BoardingOutcome,
  BoardingTeam,
  BoardingUnit,
  BoardingTacticalService,
  CreateBoardingEncounterOptions,
  BoardingSuppressionZone,
} from '../../core/boarding-types';
import {
  boardingCanHoldCover,
  boardingCanOpenDoor,
  boardingInExtractionZone,
  boardingHasLineOfSight,
  boardingHexBlocked,
  boardingHexDistance,
  boardingHexKey,
} from './boarding-geometry';
import { reactToDisengagement, reactToMovement } from './boarding-reactions';
import { resolveBoardingCone } from './boarding-area-effects';
import { resolveBoardingAttack } from './boarding-attack-resolution';
import { EmergencyBoardingLoot } from './emergency-boarding-loot';
import * as encounterState from './boarding-encounter-state';
import {
  MAX_AP,
  attackChance,
  clamp,
  createRandom,
  boardingAttackDamage,
  boardingMovementPath,
  meleeChance,
  placeTeam,
  reachableHexes,
} from './boarding-tactical-rules';

export type { BoardingTacticalService } from '../../core/boarding-types';

class BoardingTacticalRuntime implements BoardingTacticalService {
  private readonly emergency: EmergencyBoardingLoot | null;
  private readonly random: () => number;
  private readonly map: BoardingMapDefinition;
  private readonly units: BoardingUnit[];
  private readonly doorStates: Record<string, boolean>;
  private suppressionZones: BoardingSuppressionZone[] = [];
  private presentationSink: ((event: BoardingPresentationEvent) => void) | null = null;
  private randomCalls = 0;
  private round = 1;
  private activeTeam: BoardingTeam = 'player';
  private selectedUnitId: string | null = null;
  private outcome: BoardingOutcome = 'active';
  private log: { readonly round: number; readonly text: string }[] = [];

  constructor(private readonly options: CreateBoardingEncounterOptions) {
    this.random = createRandom(options.seed);
    this.emergency = options.emergency ? new EmergencyBoardingLoot(options.emergency) : null;
    const state = encounterState.createBoardingEncounterState(options);
    this.map = state.map;
    this.units = state.units;
    this.doorStates = state.doorStates;
    if (options.restore) {
      this.round = options.restore.round;
      this.activeTeam = options.restore.activeTeam;
      this.selectedUnitId = options.restore.selectedUnitId;
      this.outcome = options.restore.outcome;
      this.log = [...options.restore.log];
      this.suppressionZones = options.restore.suppressionZones.map((zone) => ({
        ...zone,
        center: { ...zone.center },
      }));
      this.randomCalls = options.restore.randomCalls;
      for (let index = 0; index < this.randomCalls; index += 1) this.random();
    } else {
      placeTeam(this.map, this.doorStates, this.units, 'player');
      placeTeam(this.map, this.doorStates, this.units, 'enemy');
      this.emergency?.positionRaiders(this.map, this.doorStates, this.units);
      this.selectedUnitId = this.aliveUnits('player')[0]?.id ?? null;
      this.writeLog('Entertrupps haben Position bezogen.');
      this.updateOutcome();
    }
  }

  setPresentationSink(sink: ((event: BoardingPresentationEvent) => void) | null): void {
    this.presentationSink = sink;
  }

  private present(event: BoardingPresentationEvent): void {
    this.presentationSink?.(event);
  }

  private presentAttack(
    unitId: string,
    aim: BoardingHex,
    melee: boolean,
    results: readonly BoardingAttackResult[]
  ): void {
    this.present({ kind: 'attack', unitId, aim: { q: aim.q, r: aim.r }, melee, results });
  }

  getSnapshot(): BoardingEncounterSnapshot {
    return {
      seed: this.options.seed,
      map: this.map,
      round: this.round,
      activeTeam: this.activeTeam,
      selectedUnitId: this.selectedUnitId,
      outcome: this.outcome,
      units: this.units.map((unit) => ({
        ...unit,
        overwatchTarget: unit.overwatchTarget ? { ...unit.overwatchTarget } : null,
      })),
      doorStates: { ...this.doorStates },
      log: [...this.log],
      suppressionZones: this.suppressionZones.map((zone) => ({
        ...zone,
        center: { ...zone.center },
      })),
      allowRetreat: (this.options.allowRetreat ?? this.options.restore?.allowRetreat) !== false,
      randomCalls: this.randomCalls,
      ...(this.emergency ? { emergency: this.emergency.snapshot(this.units) } : {}),
    };
  }

  selectUnit(unitId: string | null): BoardingEncounterSnapshot {
    if (unitId === null) {
      this.selectedUnitId = null;
    } else {
      const member = this.units.find(
        (unit) => unit.id === unitId && unit.hp > 0 && !unit.withdrawn
      );
      if (member?.team === this.activeTeam) this.selectedUnitId = unitId;
    }
    return this.getSnapshot();
  }

  reachable(unitId: string, maximumAp?: number): Readonly<Record<string, number>> {
    const unit = this.unitForAction(unitId);
    if (!unit) return {};
    return reachableHexes(
      this.map,
      this.doorStates,
      this.units,
      unit,
      Math.min(unit.ap, Math.max(0, maximumAp ?? unit.ap))
    );
  }

  move(unitId: string, target: BoardingHex): boolean {
    const unit = this.unitForAction(unitId);
    if (!unit) return false;
    const costs = this.reachable(unitId);
    const cost = costs[boardingHexKey(target.q, target.r)];
    if (cost === undefined || cost <= 0 || cost > unit.ap) return false;
    const path = boardingMovementPath(this.map, costs, target, cost, this.doorStates);
    if (!path) return false;
    unit.holdingCover = false;
    let travelled = 0;
    for (const next of path) {
      const from = { q: unit.q, r: unit.r };
      this.triggerDisengagement(unit, from, next);
      if (unit.hp <= 0 || this.outcome !== 'active') break;
      unit.q = next.q;
      unit.r = next.r;
      unit.ap -= 1;
      travelled += 1;
      this.present({ kind: 'move', unitId: unit.id, from, to: { ...next } });
      this.triggerReactions(unit);
      if (unit.hp <= 0 || this.outcome !== 'active') break;
    }
    this.writeLog(unit.name + ' bewegt sich ' + travelled + ' Feld(er).');
    return true;
  }

  openDoor(unitId: string, doorId: string): boolean {
    const unit = this.unitForAction(unitId);
    const door = this.map.doors.find((entry) => entry.id === doorId);
    if (!unit || !door || unit.ap < 1 || this.doorStates[doorId]) return false;
    if (!boardingCanOpenDoor(this.map, this.doorStates, unit, door)) return false;
    this.doorStates[doorId] = true;
    this.present({ kind: 'door', doorId });
    unit.ap -= 1;
    this.writeLog(unit.name + ' öffnet ein Schott.');
    return true;
  }

  shoot(attackerId: string, targetId: string): BoardingAttackResult | null {
    const pair = this.attackPair(attackerId, targetId);
    if (!pair || pair.attacker.weapon.range <= 0) return null;
    const range = boardingHexDistance(pair.attacker, pair.target);
    if (range > pair.attacker.weapon.range) return null;
    if (!boardingHasLineOfSight(this.map, this.doorStates, pair.attacker, pair.target)) return null;
    const chance = attackChance(this.map, this.doorStates, pair.attacker, pair.target);
    if (pair.attacker.weapon.spreadMode === 'cone') {
      return (
        this.fireCone(attackerId, pair.target)?.find((result) => result.targetId === targetId) ??
        null
      );
    }
    return this.resolveAttack(pair.attacker, pair.target, chance, false);
  }

  /** A directional flamer consumes one combat action even when the corridor is empty. */
  fireCone(attackerId: string, aim: BoardingHex): readonly BoardingAttackResult[] | null {
    const unit = this.unitForAction(attackerId);
    if (!unit) return null;
    const results = resolveBoardingCone(
      this.map,
      this.doorStates,
      this.units,
      unit,
      aim,
      () => this.roll(),
      true
    );
    if (results === null) return null;
    this.presentAttack(unit.id, aim, false, results);
    this.writeLog(unit.name + ' bestreicht den Korridor: ' + results.length + ' Ziel(e).');
    this.updateOutcome();
    return results;
  }

  melee(attackerId: string, targetId: string): BoardingAttackResult | null {
    const pair = this.attackPair(attackerId, targetId);
    if (!pair || boardingHexDistance(pair.attacker, pair.target) !== 1) return null;
    if (!boardingHasLineOfSight(this.map, this.doorStates, pair.attacker, pair.target)) return null;
    return this.resolveAttack(pair.attacker, pair.target, meleeChance(pair.attacker), true);
  }

  suppress(attackerId: string, targetId: string): BoardingAttackResult | null {
    const pair = this.attackPair(attackerId, targetId);
    if (!pair || !pair.attacker.weapon.canSuppress) return null;
    const range = boardingHexDistance(pair.attacker, pair.target);
    if (range > pair.attacker.weapon.range) return null;
    if (!boardingHasLineOfSight(this.map, this.doorStates, pair.attacker, pair.target)) return null;
    const chance = clamp(
      attackChance(this.map, this.doorStates, pair.attacker, pair.target) + 12,
      10,
      95
    );
    const result = this.resolveAttack(pair.attacker, pair.target, chance, false, true);
    if (result.hit && pair.target.hp > 0) pair.target.suppressed = true;
    return result;
  }

  suppressArea(unitId: string, center: BoardingHex): boolean {
    const unit = this.unitForAction(unitId);
    if (!unit || unit.ap < 1 || unit.combatUsed || !unit.weapon.canSuppress) return false;
    if (boardingHexDistance(unit, center) > unit.weapon.range) return false;
    if (boardingHexBlocked(this.map, this.doorStates, center.q, center.r)) return false;
    if (!boardingHasLineOfSight(this.map, this.doorStates, unit, center)) return false;
    unit.ap -= 1;
    unit.combatUsed = true;
    unit.rangedActions += 1;
    this.suppressionZones.push({
      ownerId: unit.id,
      team: unit.team,
      center: { ...center },
    });
    for (const target of this.units) {
      if (
        target.team !== unit.team &&
        target.hp > 0 &&
        !target.withdrawn &&
        boardingHexDistance(target, center) <= 1 &&
        boardingHasLineOfSight(this.map, this.doorStates, unit, target)
      ) {
        target.suppressed = true;
      }
    }
    this.presentAttack(unit.id, center, false, []);
    this.writeLog(unit.name + ' legt ein Unterdrückungsfeld.');
    return true;
  }

  overwatch(unitId: string, target: BoardingHex): boolean {
    const unit = this.unitForAction(unitId);
    if (!unit || unit.ap < 2 || unit.combatUsed || unit.weapon.range < 1) return false;
    if (boardingHexDistance(unit, target) > unit.weapon.range) return false;
    if (boardingHexBlocked(this.map, this.doorStates, target.q, target.r)) return false;
    if (!boardingHasLineOfSight(this.map, this.doorStates, unit, target)) return false;
    unit.ap -= 2;
    unit.combatUsed = true;
    unit.overwatch = true;
    unit.overwatchTarget = { ...target };
    this.writeLog(unit.name + ' sichert den Korridor.');
    return true;
  }

  holdCover(unitId: string): boolean {
    const unit = this.unitForAction(unitId);
    if (!unit || unit.ap < 1 || unit.combatUsed) return false;
    if (!boardingCanHoldCover(this.map, unit)) return false;
    unit.ap -= 1;
    unit.combatUsed = true;
    unit.holdingCover = true;
    this.writeLog(unit.name + ' hält die Deckung.');
    return true;
  }

  endTurn(): BoardingEncounterSnapshot {
    if (this.outcome !== 'active') return this.getSnapshot();
    this.activeTeam = this.activeTeam === 'player' ? 'enemy' : 'player';
    if (this.activeTeam === 'player') this.round += 1;
    if (this.options.emergency && this.round > this.options.emergency.roundLimit) {
      this.collapseEmergency();
      return this.getSnapshot();
    }
    for (const unit of this.aliveUnits(this.activeTeam)) {
      unit.ap = MAX_AP;
      unit.combatUsed = false;
      unit.overwatch = false;
      unit.overwatchTarget = null;
      unit.suppressed = false;
      unit.reactionUsed = false;
    }
    this.suppressionZones = this.suppressionZones.filter((zone) => zone.team !== this.activeTeam);
    this.selectedUnitId = this.aliveUnits(this.activeTeam)[0]?.id ?? null;
    this.writeLog((this.activeTeam === 'player' ? 'Eigener' : 'Feindlicher') + ' Zug beginnt.');
    return this.getSnapshot();
  }

  retreat(unitId?: string): BoardingEncounterSnapshot {
    const allowRetreat = this.options.allowRetreat ?? this.options.restore?.allowRetreat;
    const playerAttacks = allowRetreat !== false;
    const attacker = this.emergency ? this.activeTeam : playerAttacks ? 'player' : 'enemy';
    if (this.outcome !== 'active' || this.activeTeam !== attacker) return this.getSnapshot();
    // Enemy evacuation is an explicit AI action, never a player button action.
    if (attacker === 'enemy' && !unitId) return this.getSnapshot();
    if (!this.map.extraction) {
      if (attacker === 'player') {
        this.outcome = 'retreat';
        this.writeLog('Entertrupp zieht sich zurück.');
      }
      return this.getSnapshot();
    }
    const id = unitId ?? this.selectedUnitId;
    const unit = id ? this.unitForAction(id) : null;
    if (!unit || !boardingInExtractionZone(this.map, unit, attacker)) return this.getSnapshot();
    unit.withdrawn = true;
    unit.ap = 0;
    unit.overwatch = false;
    unit.overwatchTarget = null;
    unit.holdingCover = false;
    this.suppressionZones = this.suppressionZones.filter((zone) => zone.ownerId !== unit.id);
    this.writeLog(unit.name + ' wurde evakuiert.');
    this.selectedUnitId = this.aliveUnits(attacker)[0]?.id ?? null;
    this.updateOutcome();
    return this.getSnapshot();
  }

  recoverLoot(unitId: string, lootId: string): boolean {
    const unit = this.unitForAction(unitId);
    if (!unit || !this.emergency?.recover(unit, lootId, this.units, this.map, this.doorStates))
      return false;
    this.writeLog(unit.name + ' sichert eine Schiffskomponente.');
    return true;
  }

  unloadLoot(unitId: string): boolean {
    const unit = this.unitForAction(unitId);
    if (!unit || unit.team !== 'player' || !boardingInExtractionZone(this.map, unit)) return false;
    if (!this.emergency?.unload(unit)) return false;
    this.writeLog(unit.name + ' übergibt das Modul an das eigene Schiff.');
    return true;
  }

  private collapseEmergency(): void {
    this.emergency?.collapse(this.units);
    for (const unit of this.units) {
      if (!unit.withdrawn) unit.hp = 0;
    }
    this.writeLog('RUMPFBRUCH · Wrack zerstört.');
    this.updateOutcome();
  }

  private roll(): number {
    this.randomCalls += 1;
    return this.random();
  }

  private reactiveAttack(
    attacker: BoardingUnit,
    target: BoardingUnit,
    chance: number,
    melee: boolean
  ): void {
    if (!melee && attacker.weapon.spreadMode === 'cone') {
      const hits = resolveBoardingCone(
        this.map,
        this.doorStates,
        this.units,
        attacker,
        target,
        () => this.roll(),
        false
      );
      if (hits) {
        this.presentAttack(attacker.id, target, false, hits);
        this.writeLog(attacker.name + ' reagiert mit Flammenkegel: ' + hits.length + ' Ziel(e).');
        this.updateOutcome();
        return;
      }
    }
    const hit = this.roll() * 100 < chance;
    const damage = hit ? boardingAttackDamage(attacker, target, melee) : 0;
    target.hp = Math.max(0, target.hp - damage);
    if (melee) attacker.meleeActions += 1;
    else attacker.rangedActions += 1;
    this.presentAttack(attacker.id, target, melee, [
      {
        attackerId: attacker.id,
        targetId: target.id,
        hit,
        chancePercent: chance,
        damage,
        targetHp: target.hp,
        targetDefeated: target.hp <= 0,
      },
    ]);
    const outcomeText = hit ? damage + ' Schaden.' : 'verfehlt.';
    this.writeLog(attacker.name + ' reagiert auf ' + target.name + ': ' + outcomeText);
    this.updateOutcome();
  }

  private triggerDisengagement(
    mover: BoardingUnit,
    previous: BoardingHex,
    next: BoardingHex
  ): void {
    reactToDisengagement(
      this.units,
      mover,
      previous,
      next,
      (attacker, target, chance, melee) => this.reactiveAttack(attacker, target, chance, melee),
      () => this.outcome === 'active',
      (enemy, position) => boardingHasLineOfSight(this.map, this.doorStates, enemy, position)
    );
  }

  private triggerReactions(mover: BoardingUnit): void {
    this.suppressionZones = reactToMovement(
      this.map,
      this.doorStates,
      this.units,
      this.suppressionZones,
      mover,
      (attacker, target, chance, melee) => this.reactiveAttack(attacker, target, chance, melee),
      () => this.outcome === 'active'
    );
  }

  private unitForAction(unitId: string): BoardingUnit | null {
    const unit =
      this.units.find((entry) => entry.id === unitId && entry.hp > 0 && !entry.withdrawn) ?? null;
    return unit?.team === this.activeTeam && this.outcome === 'active' ? unit : null;
  }

  private attackPair(
    attackerId: string,
    targetId: string
  ): { readonly attacker: BoardingUnit; readonly target: BoardingUnit } | null {
    const attacker = this.unitForAction(attackerId);
    const target =
      this.units.find((unit) => unit.id === targetId && unit.hp > 0 && !unit.withdrawn) ?? null;
    if (
      !attacker ||
      !target ||
      target.team === attacker.team ||
      attacker.ap < 1 ||
      attacker.combatUsed
    ) {
      return null;
    }
    return { attacker, target };
  }

  private resolveAttack(
    attacker: BoardingUnit,
    target: BoardingUnit,
    chancePercent: number,
    melee: boolean,
    suppress = false
  ): BoardingAttackResult {
    const { result, log } = resolveBoardingAttack(
      attacker,
      target,
      chancePercent,
      melee,
      suppress,
      () => this.roll()
    );
    this.writeLog(log);
    this.updateOutcome();
    this.presentAttack(attacker.id, target, melee, [result]);
    return result;
  }

  private aliveUnits(team: BoardingTeam): BoardingUnit[] {
    return this.units.filter((unit) => unit.team === team && unit.hp > 0 && !unit.withdrawn);
  }

  private updateOutcome(): void {
    if (this.emergency && this.aliveUnits('player').length > 0) return;
    this.outcome = encounterState.boardingEncounterOutcome(this.units, this.outcome);
  }

  private writeLog(text: string): void {
    this.log = [{ round: this.round, text }, ...this.log].slice(0, 40);
  }
}

export function createBoardingTacticalService(
  options: CreateBoardingEncounterOptions
): BoardingTacticalService {
  return new BoardingTacticalRuntime(options);
}
