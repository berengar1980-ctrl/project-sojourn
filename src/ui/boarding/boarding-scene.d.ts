import type {
  BoardingEncounterSnapshot,
  BoardingHex,
  BoardingPresentationEvent,
} from '../../core/boarding-types';

export interface BoardingScene {
  readonly host: HTMLElement;
  readonly busy: boolean;
  enqueue(event: BoardingPresentationEvent): void;
  update(snapshot: BoardingEncounterSnapshot, reachable: Readonly<Record<string, number>>): void;
  reset(): void;
  destroy(): void;
}

export function createBoardingScene(
  onHex: (hex: BoardingHex) => void,
  onIdle: () => void
): BoardingScene;
