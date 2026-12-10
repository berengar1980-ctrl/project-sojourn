import type { WorldPoint } from '../../core/world-types';
import {
  planMiningApproachRoute,
  type PointRoutePlanningOptions,
  type RoutePlanningOptions,
} from './local-space-navigation';

import { planPointRouteWithPreview } from './local-space-route-preview';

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

interface RouteWorkerResponse {
  readonly id: number;
  readonly route: readonly WorldPoint[];
  readonly compromised: boolean;
}

self.addEventListener('message', (event: MessageEvent<RouteWorkerRequest>) => {
  const plan =
    event.data.kind === 'point'
      ? planPointRouteWithPreview(event.data.options)
      : { route: planMiningApproachRoute(event.data.options), compromised: false };
  const response: RouteWorkerResponse = { id: event.data.id, ...plan };
  self.postMessage(response);
});
