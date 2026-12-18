import type { BoardingEncounterSnapshot, BoardingUnit } from '../../core/boarding-types';

export const BOARDING_CHECKPOINT_KEY = 'sojourn.boarding.tactical.v1';

export interface BoardingCheckpointStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface SavedCheckpoint {
  readonly version: 1;
  readonly snapshot: BoardingEncounterSnapshot;
}

function validNumber(value: number, minimum: number, maximum: number): boolean {
  return Number.isFinite(value) && value >= minimum && value <= maximum;
}

/** The saved snapshot may change HP/AP, but never identities, weapons, topology or seed. */
function checkpointIdentity(
  current: BoardingEncounterSnapshot,
  candidate: BoardingEncounterSnapshot
): boolean {
  if (!candidate || typeof candidate !== 'object' || candidate.emergency || current.emergency)
    return false;
  if (candidate.seed !== current.seed || candidate.map?.id !== current.map.id) return false;
  if (!Array.isArray(candidate.units) || candidate.units.length !== current.units.length) {
    return false;
  }
  return candidate.outcome === 'active' && candidate.allowRetreat === current.allowRetreat;
}

function checkpointTurn(candidate: BoardingEncounterSnapshot): boolean {
  if (candidate.activeTeam !== 'player' && candidate.activeTeam !== 'enemy') return false;
  if (!validNumber(candidate.round, 1, 10000) || !Number.isInteger(candidate.round)) return false;
  return validNumber(candidate.randomCalls, 0, 100000) && Number.isInteger(candidate.randomCalls);
}

function checkpointBoard(current: BoardingEncounterSnapshot, candidate: BoardingEncounterSnapshot) {
  if (!candidate.doorStates || typeof candidate.doorStates !== 'object') return false;
  const expectedDoorIds = current.map.doors.map((door) => door.id);
  if (Object.keys(candidate.doorStates).length !== expectedDoorIds.length) return false;
  if (expectedDoorIds.some((id) => typeof candidate.doorStates[id] !== 'boolean')) return false;
  if (!Array.isArray(candidate.log) || candidate.log.length > 40) return false;
  if (candidate.log.some((entry) => !entry || typeof entry.text !== 'string')) return false;
  if (candidate.selectedUnitId !== null) {
    if (!candidate.units.some((unit) => unit.id === candidate.selectedUnitId)) return false;
  }
  return true;
}

function compatibleCheckpointUnit(
  original: BoardingUnit | undefined,
  saved: BoardingUnit
): boolean {
  if (!original || original.team !== saved.team || original.maxHp !== saved.maxHp) return false;
  if (original.weapon.id !== saved.weapon?.id) return false;
  if (original.meleeWeapon.id !== saved.meleeWeapon?.id) return false;
  if (!validNumber(saved.hp, 0, saved.maxHp) || !validNumber(saved.ap, 0, 3)) return false;
  if (!Number.isInteger(saved.q) || !Number.isInteger(saved.r)) return false;
  if (saved.withdrawn !== undefined && typeof saved.withdrawn !== 'boolean') return false;
  if (saved.withdrawn && saved.hp <= 0) return false;
  return true;
}

function checkpointUnits(current: BoardingEncounterSnapshot, candidate: BoardingEncounterSnapshot) {
  const usedPositions = new Set<string>();
  for (const entry of candidate.units) {
    const original = current.units.find((unit) => unit.id === entry?.id);
    if (!compatibleCheckpointUnit(original, entry)) return false;
    if (entry.q < 0 || entry.r < 0) continue;
    if (entry.q >= current.map.columns || entry.r >= current.map.rows) return false;
    const cell = entry.q + ',' + entry.r;
    if (entry.withdrawn) {
      const attacker = current.allowRetreat ? 'player' : 'enemy';
      if (entry.team !== attacker || !current.map.extraction) return false;
    }
    if (entry.hp > 0 && !entry.withdrawn && usedPositions.has(cell)) return false;
    if (entry.hp > 0 && !entry.withdrawn) usedPositions.add(cell);
  }
  return true;
}

function checkpointZones(candidate: BoardingEncounterSnapshot): boolean {
  if (!Array.isArray(candidate.suppressionZones) || candidate.suppressionZones.length > 25) {
    return false;
  }
  return candidate.suppressionZones.every((zone) =>
    candidate.units.some((unit) => unit.id === zone?.ownerId && unit.team === zone.team)
  );
}

export function compatibleBoardingCheckpoint(
  current: BoardingEncounterSnapshot,
  candidate: BoardingEncounterSnapshot
): boolean {
  return (
    checkpointIdentity(current, candidate) &&
    checkpointTurn(candidate) &&
    checkpointBoard(current, candidate) &&
    checkpointUnits(current, candidate) &&
    checkpointZones(candidate)
  );
}

/** A tactical checkpoint. The wider economy, career and navigation are not saved here. */
export function createBoardingCheckpointStore(storage: BoardingCheckpointStorage) {
  return {
    save(snapshot: BoardingEncounterSnapshot): void {
      if (snapshot.outcome !== 'active' || snapshot.emergency) {
        throw new Error('Nur aktive Enterkämpfe sind speicherbar.');
      }
      const record: SavedCheckpoint = { version: 1, snapshot };
      const serialized = JSON.stringify(record);
      if (serialized.length > 256_000) throw new Error('Der Enterkampfstand ist zu groß.');
      storage.setItem(BOARDING_CHECKPOINT_KEY, serialized);
    },
    load(): BoardingEncounterSnapshot | null {
      const serialized = storage.getItem(BOARDING_CHECKPOINT_KEY);
      if (!serialized) return null;
      if (serialized.length > 256_000) throw new Error('Der Enterkampfstand ist zu groß.');
      const parsed: unknown = JSON.parse(serialized, (key, value: unknown) => {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
          throw new Error('Ungültiger Schlüssel im Enterkampfstand.');
        }
        return value;
      });
      if (!parsed || typeof parsed !== 'object' || !('version' in parsed)) {
        throw new Error('Ungültiger Enterkampfstand.');
      }
      const record = parsed as Partial<SavedCheckpoint>;
      if (record.version !== 1 || !record.snapshot) {
        throw new Error('Nicht unterstützte Enterkampf-Speicherversion.');
      }
      return record.snapshot;
    },
    clear(): void {
      storage.removeItem(BOARDING_CHECKPOINT_KEY);
    },
  };
}
