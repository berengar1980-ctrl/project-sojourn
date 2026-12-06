import {
  DEPOT_TRANSFER_SECONDS,
  depotTransferReady,
  isLogisticsDepotId,
  type DepotDeliveryQuote,
  type DepotTransferProgress,
} from '../core/logistics-depot';
import type { SalvageSceneOptions } from './game-controller-salvage-types';
import type { SalvageLocalSpaceService } from '../systems/salvage/salvage-local-space-service';

interface PendingTransfer {
  readonly depotId: string;
  readonly pickup: boolean;
  elapsed: number;
}

interface DepotFeedback {
  pending: PendingTransfer | null;
  message: string;
  messageSeconds: number;
}

const feedbackByScene = new WeakMap<SalvageLocalSpaceService, DepotFeedback>();

function feedbackFor(service: SalvageLocalSpaceService): DepotFeedback {
  let feedback = feedbackByScene.get(service);
  if (!feedback) {
    feedback = { pending: null, message: '', messageSeconds: 0 };
    feedbackByScene.set(service, feedback);
  }
  return feedback;
}

function report(options: SalvageSceneOptions, feedback: DepotFeedback, message: string): void {
  feedback.pending = null;
  feedback.message = message;
  feedback.messageSeconds = 8;
  options.log.write('DEPOT > ' + message);
}

function canTransfer(
  options: SalvageSceneOptions,
  snapshot: ReturnType<SalvageLocalSpaceService['getSnapshot']>,
  targetId: string
): boolean {
  const depot = snapshot.field.wrecks.find((wreck) => wreck.id === targetId);
  return Boolean(
    options.depotTrade &&
      options.location.id === targetId &&
      depot &&
      depotTransferReady(snapshot.ship, depot) &&
      snapshot.phase === 'idle' &&
      !options.isCombatActive?.()
  );
}

export function handleDepotUnload(
  options: SalvageSceneOptions,
  service: SalvageLocalSpaceService,
  targetId: string
): boolean {
  if (!isLogisticsDepotId(targetId)) return false;
  const snapshot = service.getSnapshot();
  const feedback = feedbackFor(service);
  if (feedback.pending || snapshot.selectedWreckId !== targetId) return true;
  if (!canTransfer(options, snapshot, targetId) || !options.depotTrade) return true;
  const quote = options.depotTrade.quote(snapshot.cargoCapacityTons);
  if (!quote.eligible) {
    report(options, feedback, 'KEIN UMSCHLAG VERFÜGBAR');
    return true;
  }
  if (quote.action === 'register' || quote.action === 'repay') {
    const result = options.depotTrade.unload(snapshot.cargoCapacityTons);
    report(options, feedback, depotResultText(result));
  } else if (quote.quantity > 0) {
    feedback.message = '';
    feedback.messageSeconds = 0;
    feedback.pending = { depotId: targetId, pickup: quote.action === 'pickup', elapsed: 0 };
  }
  return true;
}

export function cancelDepotTransfer(
  options: SalvageSceneOptions,
  service: SalvageLocalSpaceService
): void {
  const feedback = feedbackByScene.get(service);
  if (feedback?.pending) report(options, feedback, 'UMSCHLAG ABGEBROCHEN');
}

export function tickDepotTransfer(
  options: SalvageSceneOptions,
  service: SalvageLocalSpaceService,
  deltaSeconds: number
): void {
  const feedback = feedbackByScene.get(service);
  if (!feedback || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
  feedback.messageSeconds = Math.max(0, feedback.messageSeconds - deltaSeconds);
  const pending = feedback.pending;
  if (!pending) return;
  const snapshot = service.getSnapshot();
  if (!canTransfer(options, snapshot, pending.depotId) || !options.depotTrade) {
    cancelDepotTransfer(options, service);
    return;
  }
  pending.elapsed += deltaSeconds;
  if (pending.elapsed + 0.000001 < DEPOT_TRANSFER_SECONDS) return;
  const quote = options.depotTrade.quote(snapshot.cargoCapacityTons);
  const expectedAction = pending.pickup ? 'pickup' : undefined;
  const eligible = quote.eligible && quote.quantity > 0 && quote.action === expectedAction;
  const result = eligible ? options.depotTrade.unload(snapshot.cargoCapacityTons) : null;
  report(options, feedback, depotResultText(result));
}

interface DepotPresentation {
  depotTransfer?: DepotTransferProgress;
  depotTransferMessage?: string;
}

export function depotTransferPresentation(service: SalvageLocalSpaceService): DepotPresentation {
  const feedback = feedbackByScene.get(service);
  if (!feedback) return {};
  const pending = feedback.pending;
  const presentation: DepotPresentation = {};
  if (pending) {
    presentation.depotTransfer = {
      depotId: pending.depotId,
      pickup: pending.pickup,
      progress: Math.min(1, pending.elapsed / DEPOT_TRANSFER_SECONDS),
    };
  }
  if (feedback.messageSeconds > 0) presentation.depotTransferMessage = feedback.message;
  return presentation;
}

function depotResultText(result: DepotDeliveryQuote | null): string {
  if (!result) return 'KEIN UMSCHLAG VERFÜGBAR';
  if (result.action === 'register') return 'BEWERBUNG REGISTRIERT';
  if (result.action === 'pickup') {
    const cost = result.cargoCost ?? 0;
    return result.quantity + ' t ÜBERNOMMEN · ' + cost + ' CR BEI VERKAUF FÄLLIG';
  }
  if (result.action === 'repay') return 'WARENKOSTEN BEGLICHEN · ' + result.payout + ' CR';
  return result.quantity + ' t ABGELADEN · +' + result.payout + ' CR';
}
