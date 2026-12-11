import type { SectorNpcState } from '../../core/npc-types';
/**
 * Situational combat hostility independent of ship movement and the native 1v1 AI.
 * All combatants are addressed by unique ship IDs (not a generic "npc" faction).
 * Call recordAttack only when the attack was actually observed/registered by the
 * world; this service does not grant omniscient sensor knowledge.
 */
export type ConflictRole = 'player' | 'npc' | 'drone' | 'pirate';
export type CivilianRole = 'miner' | 'freighter' | 'scavenger' | 'patrol' | 'escort' | 'other';

export interface ConflictParticipant {
  readonly id: string;
  readonly role: ConflictRole;
  /** Pirate ships belonging to the same crew/group do not attack one another. */
  readonly pirateGroup?: string;
  /** For civilian intervention, not a separate combat faction. */
  readonly civilianRole?: CivilianRole;
  readonly armed?: boolean;
}

export interface ConflictAttack {
  readonly attackerId: string;
  readonly victimId: string;
  /** Ship IDs which detected or received a reliable report of this attack. */
  readonly witnessedBy: readonly string[];
}

export interface ConcessionViolation {
  readonly offenderId: string;
  /** Only drones that actually detected a violation may respond. */
  readonly witnessedBy: readonly string[];
  /** A warning alone is not an authorization for lethal force. */
  readonly escalatedToHostility: boolean;
}

export interface ConflictManager {
  include(participant: ConflictParticipant): void;
  isHostile(sourceId: string, targetId: string): boolean;
  recordAttack(event: ConflictAttack): void;
  recordConcessionViolation(event: ConcessionViolation): void;
  /** Replace event-specific state when a combat encounter ends. */
  clearEncounter(): void;
  /** A predicate usable by FleetCombat when its faction keys are ship IDs. */
  hostility(): (sourceId: string, targetId: string) => boolean;
}

export function createConflictManager(
  participants: readonly ConflictParticipant[]
): ConflictManager {
  const members = new Map<string, ConflictParticipant>();
  const register = (participant: ConflictParticipant) => {
    if (!participant.id || members.has(participant.id))
      throw new Error('Conflict participant ship IDs must be nonempty and unique');
    if (participant.role === 'pirate' && !participant.pirateGroup)
      throw new Error('Every pirate must have a pirateGroup');
    members.set(participant.id, participant);
  };
  participants.forEach(register);

  const directed = new Map<string, Set<string>>();
  const mark = (sourceId: string, targetId: string): void => {
    if (sourceId === targetId) return;
    const targets = directed.get(sourceId) ?? new Set<string>();
    targets.add(targetId);
    directed.set(sourceId, targets);
  };
  const member = (id: string): ConflictParticipant => {
    const found = members.get(id);
    if (!found) throw new Error('Unknown conflict participant: ' + id);
    return found;
  };
  const baseHostile = (source: ConflictParticipant, target: ConflictParticipant): boolean => {
    if (source.id === target.id) return false;
    if (source.role === 'drone' || target.role === 'drone') return false;
    if (source.role === 'pirate' || target.role === 'pirate') {
      return !(
        source.role === 'pirate' &&
        target.role === 'pirate' &&
        source.pirateGroup === target.pirateGroup
      );
    }
    return false;
  };
  const isHostile = (sourceId: string, targetId: string): boolean => {
    const source = member(sourceId);
    const target = member(targetId);
    return baseHostile(source, target) || (directed.get(sourceId)?.has(targetId) ?? false);
  };

  return {
    include(participant) {
      if (!members.has(participant.id)) register(participant);
    },
    isHostile,
    recordAttack({ attackerId, victimId, witnessedBy }: ConflictAttack): void {
      const attacker = member(attackerId);
      const victim = member(victimId);
      if (attackerId === victimId) return;
      // An actual attack always establishes immediate mutual self-defence.
      mark(attackerId, victimId);
      mark(victimId, attackerId);
      const witnesses = new Set(witnessedBy);
      for (const witnessId of witnesses) {
        const witness = member(witnessId);
        if (witnessId === attackerId || witnessId === victimId) continue;
        if (witness.role === 'drone') {
          // Security drones protect attacked civilians and players, including
          // a player attacked by a civilian NPC. They do not join pirate sides.
          if (victim.role === 'player' || victim.role === 'npc') {
            mark(witness.id, attackerId);
            mark(attackerId, witness.id);
          }
        } else if (
          witness.role === 'npc' &&
          attacker.role === 'pirate' &&
          (victim.role === 'player' || victim.role === 'npc') &&
          (witness.civilianRole === 'patrol' ||
            witness.civilianRole === 'escort' ||
            witness.armed === true)
        ) {
          // Armed NPCs can aid either the player or another civilian NPC
          // against a pirate. Unarmed miners/freighters do not suicide-charge.
          mark(witness.id, attackerId);
          mark(attackerId, witness.id);
        }
      }
    },
    recordConcessionViolation({
      offenderId,
      witnessedBy,
      escalatedToHostility,
    }: ConcessionViolation): void {
      const offender = member(offenderId);
      if (offender.role === 'pirate' || !escalatedToHostility) return;
      for (const id of new Set(witnessedBy)) {
        const witness = member(id);
        if (witness.role !== 'drone' || witness.id === offenderId) continue;
        mark(witness.id, offenderId);
        mark(offenderId, witness.id);
      }
    },
    clearEncounter(): void {
      directed.clear();
    },
    hostility: () => isHostile,
  };
}

export function npcConflictParticipant(npc: SectorNpcState): ConflictParticipant {
  if (npc.id.startsWith('security-drone:')) return { id: npc.id, role: 'drone', armed: true };
  if (npc.pirate || npc.job === 'pirate') {
    return {
      id: npc.id,
      role: 'pirate',
      pirateGroup: npc.factionId ?? npc.pirateMark ?? 'pirates',
    };
  }
  return {
    id: npc.id,
    role: 'npc',
    civilianRole: npc.job === 'salvager' ? 'scavenger' : npc.job,
    armed: npc.job === 'patrol' || (npc.installedComponents?.weapon?.length ?? 0) > 0,
  };
}
