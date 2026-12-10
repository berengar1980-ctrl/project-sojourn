import type { PointRoutePlanningOptions, RoutePlanningOptions } from './local-space-navigation';
import {
  planMiningApproachWithPreview,
  planPointRouteWithPreview,
  type PreviewedRoutePlan,
} from './local-space-route-preview';

type RouteWorkerRequest =
  | {
      readonly id: number;
      readonly kind: 'mining';
      readonly options: RoutePlanningOptions;
    }
  | {
      readonly id: number;
      readonly kind: 'point';
      readonly options: PointRoutePlanningOptions;
    };

interface RouteWorkerResponse extends PreviewedRoutePlan {
  readonly id: number;
}

self.addEventListener('message', (event: MessageEvent<RouteWorkerRequest>) => {
  const plan =
    event.data.kind === 'point'
      ? planPointRouteWithPreview(event.data.options)
      : planMiningApproachWithPreview(event.data.options);
  const response: RouteWorkerResponse = { id: event.data.id, ...plan };
  self.postMessage(response);
});
