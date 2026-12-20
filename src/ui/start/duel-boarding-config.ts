import type { BoardingUnitTemplate } from '../../core/boarding-types';
import { meleeVisual } from '../../data/boarding/personal-weapon-visuals.js';
import {
  personalMeleeProfiles,
  personalRangedProfiles,
} from '../../systems/boarding/boarding-personal-profiles';
import { equipDuelSoldier, type DuelSoldierLoadout } from './duel-boarding';

export type SoldierDrafts = Record<string, DuelSoldierLoadout>;
const teamColors = ['#b58946', '#527b94'] as const;

export function soldierLoadout(
  unit: BoardingUnitTemplate,
  drafts: SoldierDrafts,
  team: number
): DuelSoldierLoadout {
  return (drafts[unit.id] ??= { armorColor: teamColors[team]! });
}

function label(title: string, input: HTMLElement) {
  const element = document.createElement('label');
  element.textContent = title;
  element.append(input);
  return element;
}

function weaponPicker(
  title: string,
  current: { readonly id: string; readonly name: string } | undefined,
  choices: readonly {
    readonly id: string;
    readonly name: string;
    readonly damage: number;
    readonly armorPenetration: number;
  }[],
  onChange: (id: string) => void,
  hasModel: (id: string) => boolean = () => true
) {
  const select = document.createElement('select');
  if (current && !choices.some((profile) => profile.id === current.id)) {
    select.append(new Option(current.name, current.id));
  }
  for (const profile of choices) {
    select.append(
      new Option(
        profile.name +
          ' · ' +
          profile.damage +
          ' S / ' +
          profile.armorPenetration +
          ' RD' +
          (hasModel(profile.id) ? '' : ' · ohne 3D-Modell'),
        profile.id
      )
    );
  }
  select.value = current?.id ?? select.options[0]?.value ?? '';
  select.addEventListener('change', () => onChange(select.value));
  return label(title, select);
}

function soldierCard(unit: BoardingUnitTemplate, drafts: SoldierDrafts, team: number) {
  const fieldset = document.createElement('fieldset');
  fieldset.className = 'duel-boarding-soldier';
  const legend = document.createElement('legend');
  legend.textContent = unit.name;
  const current = soldierLoadout(unit, drafts, team);
  const equipped = equipDuelSoldier(unit, current);
  const stats = document.createElement('p');
  stats.textContent =
    'LP ' +
    (unit.hp ?? 10) +
    ' · Rüstung ' +
    (unit.armor ?? 0) +
    ' · Fernkampf ' +
    (unit.rangedSkill ?? 50) +
    ' · Nahkampf ' +
    (unit.meleeSkill ?? 45);
  const color = document.createElement('input');
  color.type = 'color';
  color.value = current.armorColor ?? teamColors[team]!;
  const update = (patch: DuelSoldierLoadout) => {
    drafts[unit.id] = { ...drafts[unit.id], ...patch };
  };
  color.addEventListener('input', () => update({ armorColor: color.value }));
  fieldset.append(
    legend,
    stats,
    label('Rüstungsfarbe', color),
    weaponPicker(
      'Fernkampfwaffe',
      equipped.weapon,
      Object.values(personalRangedProfiles),
      (rangedId) => update({ rangedId })
    ),
    weaponPicker(
      'Nahkampfwaffe',
      equipped.meleeWeapon,
      Object.values(personalMeleeProfiles),
      (meleeId) => update({ meleeId }),
      (id) => meleeVisual(id) !== null
    )
  );
  return fieldset;
}

export function boardingSoldierCards(
  units: readonly BoardingUnitTemplate[],
  drafts: SoldierDrafts,
  team: number
): HTMLElement[] {
  return units.map((unit) => soldierCard(unit, drafts, team));
}
