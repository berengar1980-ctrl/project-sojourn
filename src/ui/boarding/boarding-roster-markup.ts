import type { BoardingEncounterSnapshot, BoardingUnit } from '../../core/boarding-types';

export function escapeBoardingText(value: string): string {
  return value.replace(/[&<>"']/g, (symbol) => {
    const substitutions: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return substitutions[symbol] ?? symbol;
  });
}

/** The initials remain visible if the asset is absent or fails to load. */
export function boardingPortraitMarkup(unit: BoardingUnit): string {
  const initials = unit.name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
  const url = unit.portraitAssetUrl;
  const image =
    url && /^\/(?:portraits|crew)\/[a-z0-9_-]+\.webp$/iu.test(url)
      ? `<img src="${escapeBoardingText(url)}" alt="" draggable="false">`
      : '';
  const condition = unit.hp <= 0 ? 'is-down' : unit.hp < unit.maxHp ? 'is-wounded' : '';
  const health = Math.round(Math.max(0, Math.min(1, unit.hp / unit.maxHp)) * 100);
  return `<span class="boarding-portrait ${unit.team} ${condition}" style="--boarding-health:${health}%"><span aria-hidden="true">${escapeBoardingText(initials || '?')}</span>${image}</span>`;
}

export function boardingRosterMarkup(snapshot: BoardingEncounterSnapshot): string {
  return (['player', 'enemy'] as const)
    .map((team) => {
      const cards = snapshot.units
        .filter((unit) => unit.team === team)
        .map((unit) => {
          const selected = unit.id === snapshot.selectedUnitId ? ' is-selected' : '';
          const condition = unit.withdrawn
            ? 'EVAKUIERT'
            : unit.hp <= 0
              ? 'KAMPFUNFÄHIG'
              : unit.hp < unit.maxHp
                ? 'VERWUNDET'
                : 'EINSATZBEREIT';
          const body = `${boardingPortraitMarkup(unit)}<span><strong>${escapeBoardingText(unit.name)}</strong><small>LP ${unit.hp}/${unit.maxHp} · AP ${unit.ap}</small><small>${condition}</small></span>`;
          const classes = 'boarding-roster-card' + selected;
          if (
            team === 'player' &&
            unit.hp > 0 &&
            !unit.withdrawn &&
            snapshot.outcome === 'active'
          ) {
            return `<button type="button" class="${classes}" data-boarding-unit="${escapeBoardingText(unit.id)}">${body}</button>`;
          }
          return `<div class="${classes}">${body}</div>`;
        })
        .join('');
      return `<section class="boarding-roster"><h3>${team === 'player' ? 'ENTERTRUPP' : 'GEGNER'}</h3>${cards}</section>`;
    })
    .join('');
}
