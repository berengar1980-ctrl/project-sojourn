import type { CustomsChaseProgress, SectorNpcState } from '../../core/npc-types';
import { economyResourceById, isIllegalResource } from '../../data/economy/economy-resources';
import { raidCombatStrength } from '../npcs/npc-raid-risk';
import { defaultInstalledShipComponents, getShipDefinition } from '../ships';
import { combatEquippedWeapons } from '../combat/combat-loadout-mounts';

type Detection = { readonly id: string; readonly qty: number };
type InspectionOutcome = 'clear' | 'seized' | 'escaped' | 'resisted' | 'pending' | 'interrupted';
export type InspectionSettlement = {
  readonly losses: readonly Detection[];
  readonly finePaid: number;
};
export type InspectionFinished = (
  outcome: InspectionOutcome,
  settlement?: InspectionSettlement
) => void;
export type CustomsPursuit = (
  patrol: SectorNpcState,
  target: SectorNpcState,
  resist: boolean,
  onFinished: (outcome: 'caught' | 'escaped' | 'resisted' | 'interrupted') => void,
  progress?: CustomsChaseProgress,
  resume?: boolean
) => boolean;
interface InspectionResponse {
  readonly flee: boolean;
  readonly resist: boolean;
}

export function smugglingInspectorStrength(npc: SectorNpcState): number {
  return Math.max(0.35, Math.min(0.9, 0.48 + npc.aggression / 220));
}

export function npcSmugglingScan(
  target: SectorNpcState,
  strength: number,
  random: () => number
): readonly Detection[] {
  const concealment = Math.max(0, Math.min(0.9, target.smugglingConcealment ?? 0));
  const suspicion = Math.max(0, Math.min(100, target.smugglingSuspicion ?? 0));
  return Object.entries(target.cargo)
    .filter(([id, value]) => isIllegalResource(id) && value > 0)
    .flatMap(([id, qty]) => {
      const signal = Math.min(1, qty / Math.max(1, target.cargoCapacity));
      const chance = Math.max(
        0.04,
        Math.min(
          0.96,
          0.18 + strength * 0.62 + signal * 0.2 + suspicion * 0.002 - concealment * 0.58
        )
      );
      return random() < chance ? [{ id, qty: Math.floor(qty) }] : [];
    });
}

function contrabandValue(detected: readonly Detection[]): number {
  return detected.reduce(
    (sum, item) => sum + item.qty * (economyResourceById(item.id)?.basePrice ?? 0),
    0
  );
}

function inspectionResponse(
  target: SectorNpcState,
  patrolPresent: boolean,
  value: number,
  random: () => number,
  patrol?: SectorNpcState
): InspectionResponse {
  if (!patrolPresent) return { flee: false, resist: false };
  const pressure = value / Math.max(1, value + target.credits);
  const aggression = target.aggression / 100;
  const risk = target.personality?.riskTolerance ?? aggression;
  const fleeChance = Math.min(0.62, 0.1 + aggression * 0.2 + pressure * 0.3);
  const resistChance =
    patrol && canResistCustoms(target, patrol)
      ? Math.min(0.65, 0.05 + aggression * 0.2 + risk * 0.15 + pressure * 0.25)
      : 0;
  const roll = random();
  return {
    resist: roll < resistChance,
    flee: roll >= resistChance && roll < resistChance + fleeChance,
  };
}

/** Only actual armed smugglers may resist a real customs contact. */
export function canResistCustoms(target: SectorNpcState, patrol: SectorNpcState): boolean {
  if (!target.smuggler || target.job !== 'freighter' || target.pirate) return false;
  const ship = getShipDefinition(target.shipId);
  if (!ship || target.hullHp < target.hullMaxHp * 0.55) return false;
  const installed = target.installedComponents ?? defaultInstalledShipComponents(ship);
  const armed = combatEquippedWeapons(ship, installed.weapon ?? []).length > 0;
  const confidence = raidCombatStrength(target) / Math.max(1, raidCombatStrength(patrol));
  return armed && target.aggression >= 55 && confidence >= 0.65;
}

function seizeCargo(target: SectorNpcState, detected: readonly Detection[]): number {
  let seized = 0;
  for (const item of detected) {
    const held = Math.max(0, Math.floor(target.cargo[item.id] ?? 0));
    const amount = Math.min(held, item.qty);
    seized += amount;
    if (held > amount) target.cargo[item.id] = held - amount;
    else delete target.cargo[item.id];
  }
  return seized;
}

function settleConfiscation(
  target: SectorNpcState,
  detected: readonly Detection[],
  value: number,
  response: InspectionResponse
): InspectionOutcome {
  const seized = seizeCargo(target, detected);
  const fine = Math.round(
    (50000 + value * 1.5) * (response.resist ? 1.5 : response.flee ? 1.25 : 1)
  );
  const paid = Math.min(Math.max(0, target.credits), fine);
  target.credits -= paid;
  target.smugglingFinesPaid = (target.smugglingFinesPaid ?? 0) + paid;
  target.smugglingUnpaidFines = (target.smugglingUnpaidFines ?? 0) + fine - paid;
  target.smugglingConfiscated = (target.smugglingConfiscated ?? 0) + seized;
  target.smugglingSuspicion = Math.min(
    100,
    (target.smugglingSuspicion ?? 0) + (response.resist ? 35 : response.flee ? 20 : 8)
  );
  target.activity = 'Zoll: ' + seized + ' t beschlagnahmt · Strafe ' + paid + ' CR';
  return 'seized';
}

/** Contraband is only confiscated when a probabilistic physical scan succeeds. */
export function resolveNpcSmugglingInspection(
  target: SectorNpcState,
  patrol: SectorNpcState | null,
  strength: number,
  random: () => number = Math.random,
  pursue?: CustomsPursuit,
  onFinished: InspectionFinished = () => {}
): InspectionOutcome {
  target.smugglingInspections = (target.smugglingInspections ?? 0) + 1;
  const detected = npcSmugglingScan(target, strength, random);
  if (detected.length === 0) {
    target.smugglingSuspicion = Math.max(0, (target.smugglingSuspicion ?? 0) - 2);
    target.activity = 'Zollkontrolle ohne Befund';
    return 'clear';
  }
  const value = contrabandValue(detected);
  const response = inspectionResponse(target, Boolean(patrol), value, random, patrol ?? undefined);
  if (patrol && (response.flee || response.resist) && pursue) {
    target.smugglingPursuit = {
      patrolId: patrol.id,
      resist: response.resist,
      evidence: detected,
      phase: 'pursuit',
      progress: { initialDistance: 0 },
    };
    const started = pursue(
      patrol,
      target,
      response.resist,
      (outcome) => finishNpcCustomsPursuit(target, outcome, onFinished),
      target.smugglingPursuit.progress
    );
    if (started) return 'pending';
    delete target.smugglingPursuit;
    return 'interrupted';
  }
  return settleConfiscation(target, detected, value, response);
}

/** The pending evidence is owned by the checkpointed smuggler, not a transient closure. */
export function finishNpcCustomsPursuit(
  target: SectorNpcState,
  outcome: 'caught' | 'escaped' | 'resisted' | 'interrupted',
  onFinished: InspectionFinished
): void {
  const pending = target.smugglingPursuit;
  if (!pending) return;
  if (outcome === 'resisted') {
    if (pending.phase === 'combat') return;
    pending.phase = 'combat';
    target.smugglingSuspicion = Math.min(100, (target.smugglingSuspicion ?? 0) + 35);
    onFinished('resisted');
    return;
  }
  delete target.smugglingPursuit;
  if (outcome === 'caught') {
    const losses = pending.evidence
      .map((item) => ({
        id: item.id,
        qty: Math.min(item.qty, Math.max(0, Math.floor(target.cargo[item.id] ?? 0))),
      }))
      .filter((item) => item.qty > 0);
    const before = target.smugglingFinesPaid ?? 0;
    settleConfiscation(target, losses, contrabandValue(losses), {
      resist: pending.resist,
      flee: !pending.resist,
    });
    onFinished('seized', { losses, finePaid: (target.smugglingFinesPaid ?? 0) - before });
  } else if (outcome === 'escaped') {
    target.smugglingSuspicion = Math.min(100, (target.smugglingSuspicion ?? 0) + 18);
    target.smugglingEscapes = (target.smugglingEscapes ?? 0) + 1;
    onFinished('escaped');
  } else onFinished('interrupted');
}

export function scanPlayerPatrolCargo(
  target: SectorNpcState,
  sensorSkill: number,
  random: () => number = Math.random
): readonly Detection[] {
  const strength = Math.max(0.25, Math.min(0.97, 0.34 + sensorSkill / 145));
  return npcSmugglingScan(target, strength, random);
}

/** Settle only the evidence actually detected during the completed scan. */
export function settlePlayerPatrolCargo(
  target: SectorNpcState,
  evidence: readonly Detection[],
  recordLoss: (id: string, amount: number) => void
): { outcome: 'clear' | 'seized'; finePaid: number; confiscated: number } {
  const cargoBefore = { ...target.cargo };
  const finesBefore = target.smugglingFinesPaid ?? 0;
  const detected = evidence
    .filter((entry) => isIllegalResource(entry.id) && entry.qty > 0)
    .map((entry) => ({ id: entry.id, qty: Math.min(entry.qty, target.cargo[entry.id] ?? 0) }))
    .filter((entry) => entry.qty > 0);
  target.smugglingInspections = (target.smugglingInspections ?? 0) + 1;
  if (detected.length) {
    settleConfiscation(target, detected, contrabandValue(detected), { flee: false, resist: false });
  } else {
    target.smugglingSuspicion = Math.max(0, (target.smugglingSuspicion ?? 0) - 2);
    target.activity = 'Zollkontrolle ohne Befund';
  }
  let confiscated = 0;
  for (const [id, quantity] of Object.entries(cargoBefore)) {
    const lost = quantity - (target.cargo[id] ?? 0);
    if (lost <= 0) continue;
    recordLoss(id, lost);
    confiscated += lost;
  }
  target.smugglingInspectionCooldownSeconds = 24;
  return {
    outcome: confiscated > 0 ? 'seized' : 'clear',
    finePaid: (target.smugglingFinesPaid ?? 0) - finesBefore,
    confiscated,
  };
}

export function resolvePlayerPatrolInspection(
  target: SectorNpcState,
  sensorSkill: number,
  recordLoss: (id: string, amount: number) => void,
  random: () => number = Math.random
): { outcome: 'clear' | 'seized'; finePaid: number; confiscated: number } {
  return settlePlayerPatrolCargo(
    target,
    scanPlayerPatrolCargo(target, sensorSkill, random),
    recordLoss
  );
}

/** The NPC uses the existing evasion policy, not a second contraband scan. */
export function npcRefusesPatrolStop(
  target: SectorNpcState,
  random: () => number = Math.random
): boolean {
  const value = contrabandValue(
    Object.entries(target.cargo)
      .filter(([id, qty]) => isIllegalResource(id) && qty > 0)
      .map(([id, qty]) => ({ id, qty }))
  );
  if (value <= 0) return false;
  const response = inspectionResponse(target, true, value, random);
  return response.flee || response.resist;
}
