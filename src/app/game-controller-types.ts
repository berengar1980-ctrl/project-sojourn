import type { CampaignScenario } from '../data/campaigns/campaign-scenarios';
import type { WorldPoint } from '../core/world-types';
import type { SalvageField } from '../core/salvage-types';
import type { LocalSpaceInstance } from '../core/local-space-types';
import type { SectorNpcState } from '../core/npc-types';
import type { ShipDefinition } from '../core/ship-types';
import type { PlayerProfile } from '../core/player-profile';

import type { NavigationService } from '../systems/navigation';
import type { StagedFullCareerSession } from '../systems/persistence/career-full-session';
import type { CareerSnapshot } from '../systems/persistence/career-save-contract';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export interface GameControllerOptions {
  readonly fieldExercise?: {
    readonly npcs: SectorNpcState[];
    readonly mining?: LocalSpaceInstance;
    readonly salvage?: SalvageField;
    readonly spawns?: ReadonlyMap<string, WorldPoint>;
    prepare(context: ControllerRuntimeContext): void;
  };
  readonly scenario?: CampaignScenario;
  readonly root: HTMLElement;
  readonly ship: ShipDefinition;
  readonly playerProfile: PlayerProfile;
  readonly navigation: NavigationService;
  readonly onReturnToMainMenu: () => void;
  /** Reload the single Career slot using an entirely fresh controller. */
  readonly onLoadCareer?: () => void;
  readonly campaignSelection?: Readonly<Record<string, boolean>>;
  /** Fully validated, detached Save session; never a partially restored controller. */
  readonly restoredSession?: StagedFullCareerSession;
  /** Bind deferred campaign and local-field effects to the new controller. */
  readonly onCareerContextReady?: (context: ControllerRuntimeContext) => void;
}

export interface GameController {
  tick(deltaSeconds: number): void;
  isPaused(): boolean;
  profileSnapshot(): PlayerProfile;
  careerSnapshot(): CareerSnapshot;
  destroy(): void;
}

export function validateControllerRestore(options: GameControllerOptions): void {
  const saved = options.restoredSession;
  if (
    saved &&
    options.scenario &&
    saved.navigationWorld.world.baseWorld().id !== options.scenario.world.id
  ) {
    throw new Error('Career scenario mismatch');
  }
  if (saved && saved.navigationWorld.navigation !== options.navigation) {
    throw new Error('Career navigation must use the staged navigation authority');
  }
  if (saved && saved.commerce.ships.activeShipId !== options.ship.id) {
    throw new Error('Career ship must match the staged active ship');
  }
}
