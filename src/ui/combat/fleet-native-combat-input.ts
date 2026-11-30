import type { FleetNativeCombatRenderer } from './fleet-native-combat-renderer';

export function bindCombatCamera(
  canvas: HTMLCanvasElement,
  renderer: FleetNativeCombatRenderer,
  onSelectShip: (shipId: string | null) => void
): () => void {
  let previousDrag: { x: number; y: number } | null = null;
  let downPoint: { x: number; y: number } | null = null;
  let moved = false;
  const pointerDown = (pointerEvent: PointerEvent): void => {
    if (pointerEvent.button !== 0) return;
    previousDrag = { x: pointerEvent.clientX, y: pointerEvent.clientY };
    downPoint = previousDrag;
    moved = false;
    canvas.setPointerCapture(pointerEvent.pointerId);
  };
  const pointerMove = (pointerEvent: PointerEvent): void => {
    if (!previousDrag) return;
    if (
      downPoint &&
      Math.hypot(pointerEvent.clientX - downPoint.x, pointerEvent.clientY - downPoint.y) > 6
    )
      moved = true;
    renderer.pan(pointerEvent.clientX - previousDrag.x, pointerEvent.clientY - previousDrag.y);
    previousDrag = { x: pointerEvent.clientX, y: pointerEvent.clientY };
  };
  const pointerUp = (pointerEvent: PointerEvent): void => {
    previousDrag = null;
    if (canvas.hasPointerCapture(pointerEvent.pointerId))
      canvas.releasePointerCapture(pointerEvent.pointerId);
    if (!moved && pointerEvent.type !== 'pointercancel') {
      const rect = canvas.getBoundingClientRect();
      onSelectShip(
        renderer.pickShip(pointerEvent.clientX - rect.left, pointerEvent.clientY - rect.top)
      );
    }
    downPoint = null;
  };
  const wheel = (wheelEvent: WheelEvent): void => {
    wheelEvent.preventDefault();
    const rect = canvas.getBoundingClientRect();
    renderer.zoomAt(
      wheelEvent.deltaY < 0 ? 1.12 : 1 / 1.12,
      wheelEvent.clientX - rect.left,
      wheelEvent.clientY - rect.top
    );
  };
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('wheel', wheel, { passive: false });
  return () => {
    canvas.removeEventListener('pointerdown', pointerDown);
    canvas.removeEventListener('pointermove', pointerMove);
    canvas.removeEventListener('pointerup', pointerUp);
    canvas.removeEventListener('pointercancel', pointerUp);
    canvas.removeEventListener('wheel', wheel);
  };
}
