import { COMPONENT_TIER_LABELS } from './ship-upgrade-rules';

/** Four placement options per tier, each with the same total armor allocation. */
const ARMOR_STRENGTH_PCT = [15, 22, 29, 36, 43, 50, 57, 64, 71] as const;
const ARMOR_FACINGS = [
  { id: 'rear', label: 'Heck' },
  { id: 'front', label: 'Bug' },
  { id: 'sides', label: 'Backbord / Steuerbord' },
  { id: 'all', label: 'Rundum' },
] as const;

export function armorDefinitions() {
  return ARMOR_STRENGTH_PCT.flatMap((percent, index) =>
    ARMOR_FACINGS.map(({ id, label }) => {
      const full = percent / 100;
      const sides = full / 2;
      const all = full / 4;
      return {
        id: `armor-${id}-${index + 1}`,
        type: 'armor' as const,
        name: `Hüllenpanzerung ${label} Mk ${COMPONENT_TIER_LABELS[index]}`,
        tier: index + 1,
        power: 0,
        cost: index === 0 ? 120000 : Math.round(120000 * (index + 1) ** 2.1),
        armor: {
          front: id === 'front' ? full : id === 'all' ? all : 0,
          rear: id === 'rear' ? full : id === 'all' ? all : 0,
          port: id === 'sides' ? sides : id === 'all' ? all : 0,
          starboard: id === 'sides' ? sides : id === 'all' ? all : 0,
        },
      };
    })
  );
}
