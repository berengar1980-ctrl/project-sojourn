import type { RadioMessage } from './combat-radio';

export interface CombatRadioPanel {
  update(message: RadioMessage | null, enabled: boolean): void;
  dispose(): void;
}

const installed = new WeakSet<Document>();

function installStyles(doc: Document): void {
  if (installed.has(doc)) return;
  installed.add(doc);
  const style = doc.createElement('style');
  style.textContent = `
    .sojourn-combat-radio { position:absolute; z-index:41; bottom:11%; left:16px;
      width:min(440px, calc(100% - 32px)); max-width:100%; box-sizing:border-box;
      background:rgba(7,15,20,.96); color:#d5e6e9; border:1px solid #547786; border-left:3px solid #76aaa7;
      box-shadow:0 6px 26px #0009; font:12px ui-monospace,monospace; }
    .sojourn-combat-radio[data-side="opponent"] { left:auto; right:16px; }
    .sojourn-combat-radio[hidden], .sojourn-combat-radio [hidden] { display:none !important; }
    .sojourn-combat-radio[data-urgent="true"] { border-left-color:#dfa17a; }
    .sojourn-combat-radio[data-channel="OFFENER KANAL"] { border-left-color:#d6a86f; }
    .sojourn-radio-header { display:flex; align-items:center; gap:8px; padding:6px 9px;
      background:#142831; border-bottom:1px solid #35515d; font-size:11px; letter-spacing:.06em; }
    .sojourn-radio-channel { color:#b6d6d4; white-space:nowrap; }
    .sojourn-radio-ship { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .sojourn-radio-header button { color:#c8e2e4; border:1px solid #547786; background:#0b171d;
      cursor:pointer; font:inherit; min-width:24px; padding:2px 6px; }
    .sojourn-radio-body { display:grid; grid-template-columns:74px minmax(0,1fr); gap:12px; padding:10px; }
    .sojourn-radio-portrait { position:relative; height:88px; border:1px solid #506772;
      background:linear-gradient(145deg,#172e37,#0a1218); color:#9eb9c1;
      display:grid; place-items:center; overflow:hidden; font-size:22px; }
    .sojourn-radio-portrait img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
    .sojourn-radio-name { font-weight:bold; font-size:13px; overflow-wrap:anywhere; }
    .sojourn-radio-position { color:#a0b7bc; font-size:10px; margin-top:1px; }
    .sojourn-radio-wave { display:flex; align-items:center; gap:2px; height:19px; margin:4px 0; overflow:hidden; }
    .sojourn-radio-wave i { flex:1; min-width:1px; height:var(--height); background:#76aaa7;
      animation:sojourn-radio-signal .66s ease-in-out infinite alternate; animation-delay:var(--delay);
      transform-origin:center; }
    .sojourn-radio-line { line-height:1.45; color:#e4e9e9; overflow-wrap:anywhere; }
    @keyframes sojourn-radio-signal { from { transform:scaleY(.25); opacity:.5; }
      to { transform:scaleY(1); opacity:1; } }
    @media(prefers-reduced-motion:reduce) { .sojourn-radio-wave i { animation:none; } }
  `;
  doc.head.append(style);
}

function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? '')
      .join('')
      .toUpperCase() || '—'
  );
}

/** No per-frame element construction; the waveform is decorative and animates
 * only when visible. Missing or broken portraits keep the initials placeholder. */
export function createCombatRadioPanel(canvas: HTMLCanvasElement): CombatRadioPanel | null {
  const parent = canvas.parentElement;
  if (!parent || !canvas.isConnected) return null;
  const doc = canvas.ownerDocument;
  installStyles(doc);
  const panel = doc.createElement('aside');
  panel.className = 'sojourn-combat-radio';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Schiffsfunk');
  panel.innerHTML = `
    <div class="sojourn-radio-header">
      <strong class="sojourn-radio-channel"></strong><span class="sojourn-radio-ship"></span>
      <button type="button" aria-label="Funkfenster minimieren" aria-expanded="true">−</button>
    </div>
    <div class="sojourn-radio-body">
      <div class="sojourn-radio-portrait" aria-hidden="true"><span></span><img alt="" hidden></div>
      <div><div class="sojourn-radio-name"></div><div class="sojourn-radio-position"></div>
        <div class="sojourn-radio-wave" aria-hidden="true"></div>
        <div class="sojourn-radio-line" role="status" aria-live="polite"></div></div>
    </div>`;
  const channel = panel.querySelector<HTMLElement>('.sojourn-radio-channel')!;
  const ship = panel.querySelector<HTMLElement>('.sojourn-radio-ship')!;
  const button = panel.querySelector<HTMLButtonElement>('button')!;
  const body = panel.querySelector<HTMLElement>('.sojourn-radio-body')!;
  const placeholder = panel.querySelector<HTMLElement>('.sojourn-radio-portrait span')!;
  const image = panel.querySelector<HTMLImageElement>('img')!;
  const name = panel.querySelector<HTMLElement>('.sojourn-radio-name')!;
  const position = panel.querySelector<HTMLElement>('.sojourn-radio-position')!;
  const wave = panel.querySelector<HTMLElement>('.sojourn-radio-wave')!;
  const line = panel.querySelector<HTMLElement>('.sojourn-radio-line')!;
  for (let index = 0; index < 38; index++) {
    const bar = doc.createElement('i');
    bar.style.setProperty('--height', 3 + ((index * 19 + index * index * 3) % 16) + 'px');
    bar.style.setProperty('--delay', -(index % 11) * 0.07 + 's');
    wave.append(bar);
  }
  let minimized = false;
  button.addEventListener('click', () => {
    minimized = !minimized;
    body.hidden = minimized;
    button.textContent = minimized ? '+' : '−';
    button.setAttribute('aria-expanded', String(!minimized));
    button.setAttribute('aria-label', minimized ? 'Funkfenster öffnen' : 'Funkfenster minimieren');
  });
  image.addEventListener('error', () => (image.hidden = true));
  image.addEventListener('load', () => (image.hidden = false));
  let last: RadioMessage | null = null;
  let portrait: string | null = null;
  parent.append(panel);

  return {
    update(message, enabled) {
      const hidden = !enabled || !message;
      if (panel.hidden !== hidden) panel.hidden = hidden;
      if (!enabled || !message || message === last) return;
      last = message;
      panel.dataset.channel = message.channel;
      panel.dataset.side = message.side;
      panel.dataset.urgent = String(message.priority >= 7);
      channel.textContent = message.channel;
      ship.textContent = message.ship;
      name.textContent = message.speaker;
      position.textContent = message.position;
      placeholder.textContent = initials(message.speaker);
      line.textContent = message.line;
      if (message.portrait !== portrait) {
        portrait = message.portrait;
        image.hidden = true;
        if (portrait) image.src = portrait;
        else image.removeAttribute('src');
      }
    },
    dispose() {
      panel.remove();
    },
  };
}
