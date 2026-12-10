import type { ControllerRuntimeContext } from './game-controller-runtime-types';

/** Only a committed journey or actual location can prewarm a field. */
export function warmFieldLocation(context: ControllerRuntimeContext): string | null {
  if (context.state.mode !== 'star-map') return null;
  const navigation = context.navigation.getSnapshot();
  return navigation.destinationId ?? navigation.currentLocationId;
}
