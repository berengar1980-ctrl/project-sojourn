/** Reuse the scene's existing navigation, with a fallback for isolated panel fixtures. */
export function mountOperationsLaunchers(
  root: HTMLElement,
  orders: HTMLButtonElement,
  career: HTMLButtonElement
): void {
  orders.setAttribute('aria-haspopup', 'dialog');
  career.setAttribute('aria-haspopup', 'dialog');
  const toolbar = root.querySelector('.star-map-menu__toolbar');
  const portTabs = root.querySelector('.port-tabs');
  if (toolbar) {
    configureMapTool(orders, 'Aufträge', 'M5 4h14v17H5zM9 9h6m-6 4h6m-6 4h4');
    configureMapTool(career, 'Karriere', 'M5 20V4m0 2h13l-3 4 3 4H5');
    const system = toolbar.querySelector('[aria-label="System"]');
    toolbar.insertBefore(orders, system);
    toolbar.insertBefore(career, system);
  } else if (portTabs) {
    portTabs.append(orders, career);
  } else {
    root.append(orders, career);
  }
}

function configureMapTool(button: HTMLButtonElement, label: string, icon: string): void {
  button.classList.add('star-map-menu__tool');
  button.setAttribute('aria-label', label);
  button.title = label;
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${icon}"/></svg><span>${label}</span>`;
}

export function createOperationsSurface(root: HTMLElement) {
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.className = 'operations-launch';
  launch.textContent = 'AUFTRÄGE';
  const career = document.createElement('button');
  career.type = 'button';
  career.className = 'operations-launch operations-career-launch';
  career.textContent = 'KARRIERE';
  const dialog = document.createElement('dialog');
  dialog.className = 'operations-dialog';
  root.append(dialog);
  mountOperationsLaunchers(root, launch, career);
  return { launch, career, dialog };
}
