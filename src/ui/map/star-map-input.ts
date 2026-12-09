import type { TopdownMapRenderer } from './topdown-map-renderer';
import type { ScreenPoint } from './map-camera';
import type { StarMapPickOption } from './star-map-contact-picking';
import { createStarMapPickMenu } from './star-map-pick-menu';

interface StarMapInputOptions {
  readonly canvas: HTMLCanvasElement;
  readonly shell: HTMLElement;
  readonly renderer: TopdownMapRenderer;
  readonly onSelectLocation: (id: string) => void;
  readonly onSelectNpc: (id: string) => void;
}

function pointerPoint(canvas: HTMLCanvasElement, event: PointerEvent): ScreenPoint {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function pairGeometry(points: ReadonlyMap<number, ScreenPoint>) {
  const [a, b] = [...points.values()];
  if (!a || !b) return null;
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    distance: Math.hypot(a.x - b.x, a.y - b.y),
  };
}

function bindPointerGestures(
  canvas: HTMLCanvasElement,
  renderer: TopdownMapRenderer,
  picker: ReturnType<typeof createStarMapPickMenu>,
  select: (contact: StarMapPickOption) => void
): () => void {
  const pointers = new Map<number, ScreenPoint>();
  let moved = false;
  let dragging = false;
  let down: ScreenPoint = { x: 0, y: 0 };

  const pointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && !(event.button === 2 && renderer.is3dMode())) return;
    picker.close();
    const point = pointerPoint(canvas, event);
    if (pointers.size === 0) {
      moved = event.button !== 0;
      dragging = false;
      down = point;
    } else {
      moved = true;
      dragging = true;
    }
    pointers.set(event.pointerId, point);
    canvas.setPointerCapture(event.pointerId);
  };

  const pointerMove = (event: PointerEvent): void => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const before = pairGeometry(pointers);
    const point = pointerPoint(canvas, event);
    pointers.set(event.pointerId, point);
    const after = pairGeometry(pointers);
    if (before && after) {
      moved = true;
      renderer.pan(after.x - before.x, after.y - before.y);
      if (before.distance > 4 && after.distance > 4) {
        renderer.zoomAt(-Math.log(after.distance / before.distance) / 0.0015, after.x, after.y);
      }
      return;
    }
    if (!dragging && Math.hypot(point.x - down.x, point.y - down.y) <= 6) return;
    const origin = dragging ? last : down;
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    moved = true;
    dragging = true;
    if (
      renderer.is3dMode() &&
      (event.pointerType === 'touch' || event.shiftKey || event.buttons === 2)
    ) {
      renderer.rotate(dx, dy);
    } else renderer.pan(dx, dy);
  };

  const pointerUp = (event: PointerEvent): void => {
    if (!pointers.delete(event.pointerId) || moved || pointers.size > 0) return;
    const point = pointerPoint(canvas, event);
    const contacts = renderer.pickContacts(point.x, point.y);
    if (contacts.length > 1) picker.show(contacts, point);
    else if (contacts[0]) select(contacts[0]);
  };
  const cancel = (event: PointerEvent): void => {
    if (pointers.delete(event.pointerId)) moved = true;
  };
  const contextMenu = (event: MouseEvent): void => {
    if (renderer.is3dMode()) event.preventDefault();
  };

  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('lostpointercapture', cancel);
  canvas.addEventListener('contextmenu', contextMenu);
  return () => {
    canvas.removeEventListener('pointerdown', pointerDown);
    canvas.removeEventListener('pointermove', pointerMove);
    canvas.removeEventListener('pointerup', pointerUp);
    canvas.removeEventListener('pointercancel', cancel);
    canvas.removeEventListener('lostpointercapture', cancel);
    canvas.removeEventListener('contextmenu', contextMenu);
  };
}

export function bindStarMapInput(options: StarMapInputOptions): () => void {
  const { canvas, shell, renderer, onSelectLocation, onSelectNpc } = options;
  const select = (contact: StarMapPickOption): void => {
    if (contact.kind === 'npc') onSelectNpc(contact.id);
    else onSelectLocation(contact.id);
  };
  const picker = createStarMapPickMenu(shell, select);
  const unbindPointers = bindPointerGestures(canvas, renderer, picker, select);
  const wheel = (event: WheelEvent): void => {
    event.preventDefault();
    picker.close();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    renderer.zoomAt(event.deltaY * unit, event.offsetX, event.offsetY);
  };
  const reset = (): void => {
    picker.close();
    renderer.resetCamera();
  };
  const keyDown = (event: KeyboardEvent): void => {
    if (event.key.toLowerCase() === 'h') renderer.toggleHardpointDebug();
  };

  canvas.addEventListener('dblclick', reset);
  canvas.addEventListener('wheel', wheel, { passive: false });
  window.addEventListener('keydown', keyDown);
  return () => {
    unbindPointers();
    picker.destroy();
    canvas.removeEventListener('dblclick', reset);
    canvas.removeEventListener('wheel', wheel);
    window.removeEventListener('keydown', keyDown);
  };
}
