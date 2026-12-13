import { ESCORT_RANGE, ESCORT_SECONDS } from '../../core/career-access';
import type { PlayerEconomyState } from '../../core/economy-types';
import type { SectorNpcState } from '../../core/npc-types';
import type { WorldMap } from '../../core/world-types';
export type { PatrolAssignment } from './career-operations-checkpoint';
import {
  stageCareerPatrol,
  type CareerPatrolCheckpoint,
  type PatrolAssignment,
} from './career-operations-checkpoint';

export class PatrolCareerService {
  private mandate = false;
  private reputation = 0;
  private completed = 0;
  private inspections = 0;
  private inspectionTargetId: string | null = null;
  private inspectedDay: Record<string, number> = Object.create(null) as Record<string, number>;
  private day = 0;
  private sequence = 0;
  private assignments: PatrolAssignment[] = [];
  constructor(
    private readonly world: WorldMap,
    private readonly npcs: readonly SectorNpcState[],
    private readonly player: PlayerEconomyState,
    checkpoint?: CareerPatrolCheckpoint
  ) {
    if (checkpoint) {
      const saved = stageCareerPatrol(checkpoint, world, npcs);
      this.sequence = saved.sequence;
      this.day = saved.day;
      this.completed = saved.completed;
      this.inspections = saved.inspections ?? 0;
      Object.assign(this.inspectedDay, saved.inspectedDay ?? {});
      this.mandate = saved.mandate;
      this.reputation = saved.reputation;
      this.assignments = saved.assignments.map((job) => ({
        ...job,
        visited: [...job.visited],
      }));
    }
  }
  exportState(): CareerPatrolCheckpoint {
    return {
      version: 1,
      sequence: this.sequence,
      mandate: this.mandate,
      reputation: this.reputation,
      completed: this.completed,
      inspections: this.inspections,
      inspectedDay: { ...this.inspectedDay },
      day: this.day,
      assignments: this.assignments.map((job) => ({
        ...job,
        visited: [...job.visited],
      })),
    };
  }
  snapshot() {
    return {
      sequence: this.sequence,
      mandate: this.mandate,
      reputation: this.reputation,
      completed: this.completed,
      inspections: this.inspections,
      inspectionTargetId: this.inspectionTargetId,
      day: this.day,
      rank:
        this.completed >= 10
          ? 'Sektorwächter'
          : this.completed >= 3
            ? 'Eskortführer'
            : 'Hilfspatrouille',
      assignments: this.assignments.map((a) => ({ ...a, visited: [...a.visited] })),
    };
  }
  enlist(locationId: string): boolean {
    if (
      this.mandate ||
      this.reputation <= -20 ||
      !this.world.locations.some(
        (l) => l.id === locationId && l.activities.dock && l.stationType !== 'pirate'
      )
    )
      return false;
    this.mandate = true;
    return true;
  }
  resign(): void {
    this.mandate = false;
    this.inspectionTargetId = null;
    for (const a of this.assignments.filter((job) => job.status === 'active')) a.status = 'failed';
  }
  bountyTarget(): string | null {
    return (
      this.assignments.find((a) => a.kind === 'bounty' && a.status === 'active')?.targetId ?? null
    );
  }
  inspectionTarget(): string | null {
    return this.inspectionTargetId;
  }
  acceptInspection(npcId: string): boolean {
    const npc = this.npcs.find((entry) => entry.id === npcId);
    if (
      this.inspectionTargetId ||
      !npc ||
      npc.pirate ||
      npc.hullHp <= 0 ||
      !['freighter', 'miner', 'salvager'].includes(npc.job) ||
      npc.combatMovement ||
      npc.retiredUntilDay !== undefined ||
      !this.canInspect(npcId)
    )
      return false;
    this.inspectionTargetId = npcId;
    return true;
  }
  cancelInspection(): void {
    this.inspectionTargetId = null;
  }
  canInspect(npcId: string): boolean {
    return this.mandate && this.inspectedDay[npcId] !== this.day;
  }
  recordInspection(npcId: string, finePaid: number): number {
    if (
      this.inspectionTargetId !== npcId ||
      !this.canInspect(npcId) ||
      !this.npcs.some((npc) => npc.id === npcId && !npc.pirate)
    )
      return 0;
    this.inspectedDay[npcId] = this.day;
    if (this.inspectionTargetId === npcId) this.inspectionTargetId = null;
    this.inspections++;
    const reward = 150 + Math.min(1500, Math.max(0, Math.floor(finePaid * 0.1)));
    this.player.credits += reward;
    this.reputation = Math.min(100, this.reputation + 1);
    return reward;
  }
  offers() {
    const ports = this.world.locations.filter(
      (l) => l.activities.trade && l.stationType !== 'pirate'
    );
    return [
      ...this.npcs
        .filter(
          (n) =>
            n.job === 'freighter' &&
            !n.pirate &&
            n.travel &&
            !n.combatMovement &&
            n.hullHp > 0 &&
            n.retiredUntilDay === undefined
        )
        .map((n) => ({ kind: 'escort' as const, targetId: n.id, name: n.name, reward: 2800 })),
      ...ports
        .filter((l) => l.activities.dock)
        .map((l) => ({ kind: 'military' as const, targetId: l.id, name: l.name, reward: 6200 })),
      ...ports.map((l) => ({ kind: 'route' as const, targetId: l.id, name: l.name, reward: 800 })),
      ...this.npcs
        .filter(
          (n) =>
            n.pirate &&
            n.hullHp > 0 &&
            !(n.combatRecoverySeconds ?? 0) &&
            n.retiredUntilDay === undefined
        )
        .map((n) => ({
          kind: 'bounty' as const,
          targetId: n.id,
          name: n.name,
          reward: 1800 + Math.round(n.hullMaxHp * 4),
        })),
    ];
  }
  accept(kind: PatrolAssignment['kind'], targetId: string, originId: string): boolean {
    const port = this.world.locations.find((l) => l.id === originId && l.activities.dock);
    const offer = this.offers().find((o) => o.kind === kind && o.targetId === targetId);
    if (!this.mandate || !port || port.stationType === 'pirate' || !offer || targetId === originId)
      return false;
    if (this.assignments.some((a) => a.status === 'active' || a.status === 'completed'))
      return false;
    this.assignments.push({
      id: 'patrol-' + ++this.sequence,
      kind,
      targetId,
      reward: offer.reward,
      acceptedDay: this.day,
      deadline: this.day + 14,
      status: 'active',
      visited: [originId],
      clearSeconds: 0,
    });
    return true;
  }
  activeEscort() {
    return (
      this.assignments.find((a) => a.kind === 'escort' && a.status === 'active')?.targetId ?? null
    );
  }
  observeEscort(seconds: number, range: number) {
    const job = this.assignments.find((a) => a.kind === 'escort' && a.status === 'active');
    if (!job) return null;
    const npc = this.npcs.find((n) => n.id === job.targetId);
    if (!npc || npc.hullHp <= 0 || npc.retiredUntilDay !== undefined) {
      job.status = 'failed';
      return job.status;
    }
    if (
      !npc.travel ||
      npc.combatMovement ||
      !Number.isFinite(range) ||
      range < 0 ||
      range > ESCORT_RANGE ||
      !Number.isFinite(seconds) ||
      seconds <= 0
    )
      return null;
    job.clearSeconds = Math.min(ESCORT_SECONDS, job.clearSeconds + Math.min(seconds, 0.25));
    if (job.clearSeconds < ESCORT_SECONDS - 1e-8) return null;
    job.clearSeconds = ESCORT_SECONDS;
    job.status = 'completed';
    return job.status;
  }
  abandonBounty(id: string) {
    return this.abandon(id, 'bounty');
  }
  abandon(id: string, kind: 'escort' | 'bounty' | 'military'): boolean {
    const job = this.assignments.find(
      (a) => a.id === id && a.kind === kind && a.status === 'active'
    );
    if (!job) return false;
    job.status = 'failed';
    return true;
  }
  observeArrival(locationId: string | null, seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    for (const a of this.assignments.filter(
      (job) =>
        job.status === 'active' &&
        (job.kind === 'route' || (job.kind === 'military' && job.defeatedPirateId !== undefined))
    )) {
      if (locationId !== a.targetId) {
        a.clearSeconds = 0;
        continue;
      }
      const hostile = this.npcs.some(
        (n) =>
          n.pirate &&
          n.locationId === locationId &&
          !n.travel &&
          n.hullHp > 0 &&
          !(n.combatRecoverySeconds ?? 0)
      );
      if (hostile) {
        a.clearSeconds = 0;
        continue;
      }
      a.clearSeconds += Math.min(seconds, 0.25);
      if (a.clearSeconds >= 12) {
        a.visited.push(locationId);
        a.status = 'completed';
      }
    }
  }
  recordAttack(npc: SectorNpcState): void {
    if (npc.pirate || !this.mandate) return;
    this.reputation = Math.max(-100, this.reputation - 30);
    this.resign();
  }
  recordVictory(npcId: string, patrolShip = true): void {
    if (!this.mandate || !this.npcs.some((n) => n.id === npcId && n.pirate)) return;
    const defense = this.assignments.find((a) => a.kind === 'military' && a.status === 'active');
    if (defense && patrolShip) defense.defeatedPirateId ??= npcId;
    for (const a of this.assignments.filter(
      (job) => job.status === 'active' && job.kind === 'bounty' && job.targetId === npcId
    ))
      a.status = 'completed';
  }
  claimReward(locationId: string): number {
    if (
      !this.mandate ||
      !this.world.locations.some(
        (l) => l.id === locationId && l.activities.dock && l.stationType !== 'pirate'
      )
    )
      return 0;
    const a = this.assignments.find((job) => job.status === 'completed');
    if (!a) return 0;
    a.status = 'paid';
    this.player.credits += a.reward;
    this.completed++;
    this.reputation = Math.min(100, this.reputation + 5);
    return a.reward;
  }
  advanceDay(day: number): void {
    if (!Number.isSafeInteger(day) || day <= this.day) return;
    this.day = day;
    this.inspectedDay = Object.create(null) as Record<string, number>;
    for (const a of this.assignments.filter(
      (job) => job.status === 'active' && day > job.deadline
    )) {
      a.status = 'failed';
      this.reputation = Math.max(-100, this.reputation - 2);
    }
  }
}
