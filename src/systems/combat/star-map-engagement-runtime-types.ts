import type { StrategicCombatSnapshot } from './strategic-combat-types';
import type { CustomsChaseProgress, SectorNpcState } from '../../core/npc-types';
import type { StrategicCombatService } from './strategic-combat-service';
import type { StarMapEngagementOptions } from './star-map-engagement-contract';
import type { CareerFleetEncounter } from './career-fleet-encounter';

export interface ChaseRecord {
  readonly attackerId: string;
  readonly targetId: string;
  readonly initialDistance: number;
  customsProgress?: CustomsChaseProgress;
  elapsedSeconds?: number;
  idleSeconds?: number;
  bestDistance?: number;
  playerCustoms?: (outcome: 'caught' | 'escaped' | 'interrupted') => void;
  customs?: {
    readonly resist: boolean;
    readonly onFinished: (outcome: 'caught' | 'escaped' | 'resisted' | 'interrupted') => void;
  };
}

export interface BackgroundCombat {
  readonly first: SectorNpcState;
  readonly second: SectorNpcState;
  readonly combat: StrategicCombatService;
  readonly fleet: CareerFleetEncounter;
  readonly customs?: ChaseRecord['customs'];
}

export interface EngagementRuntime {
  readonly options: StarMapEngagementOptions;
  intervention?: ChaseRecord | null;
  playerChase: ChaseRecord | null;
  playerCombat: StrategicCombatService | null;
  playerFleet: CareerFleetEncounter | null;
  playerEnemy: SectorNpcState | null;
  /** Existing NPC customs encounter transferred to the player fleet; transient. */
  playerCustomsCombat?: BackgroundCombat;
  piratePlayerChase: ChaseRecord | null;
  readonly npcChases: Map<string, ChaseRecord>;
  readonly npcChaseCooldowns: Map<string, number>;
  readonly backgroundCombats: Map<string, BackgroundCombat>;
  readonly finishedFieldDuels: StrategicCombatSnapshot[];
  attackScanAccumulator: number;
}
