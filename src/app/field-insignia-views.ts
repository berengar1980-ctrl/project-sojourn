import { npcInsignia, type ShipInsignia } from '../core/ship-insignia';
import type { SectorNpcState } from '../core/npc-types';

export function withFieldInsignias<T extends { id: string; insignia?: ShipInsignia }>(
  contacts: readonly T[],
  npcs: readonly SectorNpcState[]
): T[] {
  const byId = new Map(npcs.map((npc) => [npc.id, npc]));
  return contacts.map((contact) => {
    const npc = byId.get(contact.id);
    return npc ? { ...contact, insignia: npcInsignia(npc) } : contact;
  });
}
