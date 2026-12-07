import type { CampaignJournalEntry } from '../../core/campaign-types';
import type { SystemLogService } from '../../core/system-log-types';
import type { StarMapViewModel } from '../../features/star-map/star-map-view-model';
import type { RouteProfile } from '../../systems/navigation/route-planner';

export interface StarMapPanelOptions {
  readonly root: HTMLElement;
  readonly model: StarMapViewModel;
  readonly log: SystemLogService;
  readonly onSelectLocation: (id: string) => void;
  readonly onSelectNpc: (id: string) => void;
  readonly onAttackNpc: (id: string) => void;
  readonly onStartTravel: () => void;
  readonly onEmergencyRefuel?: () => void;
  readonly onRouteProfileChange?: (profile: RouteProfile) => void;
  readonly onDock: () => void;
  readonly onRequestDepot?: (id: string) => void;
  readonly getCampaignJournal?: () => readonly CampaignJournalEntry[];
  readonly onCampaignChoice?: (campaignId: string, dialogueId: string, choiceId: string) => void;
}
