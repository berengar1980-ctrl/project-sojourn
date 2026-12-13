import type { SalvageLocalSpaceSnapshot, SectorSalvageEvent } from '../core/salvage-types';

/** Check completion without coupling sector-event resolution to scene rendering. */
export function completeSalvageSectorEvent(
  event: SectorSalvageEvent | null,
  alreadyResolved: boolean,
  snapshot: SalvageLocalSpaceSnapshot,
  onComplete?: (eventId: string, outcome: 'recovered' | 'destroyed' | 'cleared') => void
): boolean {
  if (!event || alreadyResolved) return alreadyResolved;
  const { wrecks } = snapshot.field;
  const status =
    event.type === 'relics'
      ? wrecks.find((w) => w.relicRole === 'vault')?.componentStatus
      : wrecks[0]?.componentStatus;
  if (
    (event.type === 'relics' || event.type === 'special-wreck') &&
    (status === 'recovered' || status === 'destroyed')
  ) {
    onComplete?.(event.id, status);
    return true;
  }
  if (!event.salvageRights && event.type !== 'special-wreck') return false;
  const complete = wrecks.every(
    (wreck) =>
      wreck.resources.every((resource) => resource.remainingAmount <= 0) &&
      wreck.componentStatus !== 'available'
  );
  if (!complete) return false;
  onComplete?.(event.id, 'cleared');
  return true;
}
