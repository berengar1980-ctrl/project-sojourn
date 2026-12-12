const pendingTransitions = new WeakSet<HTMLElement>();

export function runSceneZoomTransition(root: HTMLElement, swapScene: () => void): void {
  if (pendingTransitions.has(root)) return;
  pendingTransitions.add(root);
  const overlay = document.createElement('div');
  overlay.className = 'scene-zoom-transition';
  root.append(overlay);

  requestAnimationFrame(() => overlay.classList.add('is-active'));

  window.setTimeout(() => {
    try {
      swapScene();
      overlay.classList.add('is-swapped');
    } finally {
      pendingTransitions.delete(root);
    }
  }, 220);

  window.setTimeout(() => overlay.remove(), 520);
}
