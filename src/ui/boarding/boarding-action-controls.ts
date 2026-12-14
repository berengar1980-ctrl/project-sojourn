import type { BoardingEncounterSnapshot, BoardingUnit } from '../../core/boarding-types';
import { boardingCanHoldCover } from '../../systems/boarding/boarding-geometry';

export function boardingUnitDetails(selected: BoardingUnit | null): string {
  if (!selected) return 'Trupp wählen';
  const weapon = selected.weapon;
  const attributes = [
    selected.name,
    weapon.name,
    'Reichweite ' + weapon.range,
    'Streuung ' + weapon.spread,
    'RD ' + weapon.armorPenetration,
  ];
  if (weapon.piercing) attributes.push('Piercing +' + weapon.piercing.bonusDamage);
  if (weapon.spreadMode === 'cone') attributes.push('FLAMMENKEGEL · FREUNDESFEUER');
  return attributes.join(' · ');
}

function boardingStatusText(snapshot: BoardingEncounterSnapshot): string {
  if (snapshot.outcome !== 'active') return 'ERGEBNIS: ' + snapshot.outcome.toUpperCase();
  return '';
}

export type BoardingAction = 'move' | 'shoot' | 'suppress' | 'overwatch';

export function boardingActionControls(
  snapshot: BoardingEncounterSnapshot,
  selected: BoardingUnit | null
) {
  const finished = snapshot.outcome !== 'active';
  const canAct = !finished && snapshot.activeTeam === 'player' && !!selected;
  const cannotShoot = !selected || selected.ap < 1 || selected.combatUsed;
  return {
    canAct,
    cannotShoot,
    cannotSuppress: cannotShoot || !selected?.weapon.canSuppress,
    cannotOverwatch: !selected || selected.ap < 2 || selected.combatUsed,
    cannotHold:
      !canAct || cannotShoot || !selected || !boardingCanHoldCover(snapshot.map, selected),
  };
}

export function boardingActionButton(
  action: BoardingAction,
  selectedAction: BoardingAction,
  name: string,
  disabled: boolean
): string {
  const pressed = selectedAction === action ? 'aria-pressed="true"' : '';
  const unavailable = disabled ? 'disabled' : '';
  return `<button type="button" data-boarding-action="${action}" ${pressed} ${unavailable}>${name}</button>`;
}

export function boardingActionStatus(
  snapshot: BoardingEncounterSnapshot,
  selected: BoardingUnit | null,
  action: BoardingAction,
  checkpointMessage: string
): string {
  if (checkpointMessage) return checkpointMessage;
  if (action === 'shoot' && selected?.weapon.spreadMode === 'cone') {
    return 'FLAMMENKEGEL · Zielhex wählen · auch eigene Einheiten können getroffen werden';
  }
  return boardingStatusText(snapshot);
}
