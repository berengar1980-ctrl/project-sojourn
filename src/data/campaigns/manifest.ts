import { silentSignalCampaign } from './silent-signal';
import type { CampaignDefinition } from '../../core/campaign-types';

/** Install packages here before game.initialized is emitted. Story packages are registered before the startup event. */
export const campaignPackages: readonly CampaignDefinition[] = [silentSignalCampaign];

/** Start-scenario selection is consumed by bootstrap, never registered as a story in Narrows. */
export const TUTORIAL_SELECTION_ID = 'tutorial';
export const tutorialSelection: CampaignDefinition = {
  id: TUTORIAL_SELECTION_ID,
  title: 'Tutorial-Kampagne',
  version: 1,
  category: 'optional',
  defaultEnabled: false,
  description: 'Beginne die Karriere auf der Gefängnisstation im Tutorial-System.',
};

export const campaignMenuPackages: readonly CampaignDefinition[] = [
  tutorialSelection,
  ...campaignPackages,
];
