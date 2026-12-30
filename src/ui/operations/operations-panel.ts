import { shipRoleSupports } from '../../core/ship-types';
import { defenseMarkup } from './defense-markup';
import { supplyDetails } from './supply-details';
import { ESCORT_RANGE, ESCORT_SECONDS } from '../../core/career-access';
import { freightMarkup } from './freight-contract-markup';
import { careerMarkup, careerTabMarkup, careerTabUnlocked } from './career-register';
import { mountOperationsLaunchers } from './operations-launchers';
import type { FreightContractService } from '../../systems/operations/freight-contract-service';
import type { ShipRole } from '../../core/ship-types';
import type { WreckClaim } from '../../systems/operations/wreck-claim-registry';
import type { BlockadeService } from '../../systems/operations/blockade-service';
import type { PatrolCareerService } from '../../systems/operations/patrol-career-service';
import type { AsteroidClaimRegistry } from '../../systems/operations/asteroid-claim-registry';
import './operations.css';

export interface OperationsModel {
  supply?: ReturnType<FreightContractService['supplyBoard']> | undefined;
  credits: number;
  freight?: ReturnType<FreightContractService['snapshot']>;
  shipRole: ShipRole;
  careerLevel?: number;
  underworldContact?: boolean;
  wreckClaims: readonly WreckClaim[];
  port: boolean;
  patrolShip: boolean;
  starMap?: boolean;
  locationId: string | null;
  locationName: string;
  locations: { id: string; name: string; resources: { id: string; name: string }[] }[];
  pirates: { id: string; name: string }[];
  blockades: ReturnType<BlockadeService['snapshot']>;
  patrol: ReturnType<PatrolCareerService['snapshot']>;
  defense?: ReturnType<PatrolCareerService['offers']>[number] | undefined;
  escorts?: ReturnType<PatrolCareerService['offers']>;
  raids?: { attackerId: string; targetId: string }[];
  huntTargets?: string[];
  offers: ReturnType<PatrolCareerService['offers']>;
  claims: ReturnType<AsteroidClaimRegistry['snapshot']>['claims'];
  names: Record<string, string>;
}
export type OperationsAction =
  | 'supply-accept'
  | 'supply-deliver'
  | 'supply-cancel'
  | 'defense-accept'
  | 'defense-cancel'
  | 'escort-accept'
  | 'escort-follow'
  | 'escort-cancel'
  | 'pirate-hunt'
  | 'intervention'
  | 'customs'
  | 'bounty-cancel'
  | 'bounty-pursue'
  | 'order'
  | 'cancel'
  | 'enlist'
  | 'resign'
  | 'accept'
  | 'reward'
  | 'inspection-order'
  | 'inspection-intercept'
  | 'inspection-cancel'
  | 'navigate'
  | 'claim-route'
  | 'freight-house'
  | 'freight-intel'
  | 'freight-route'
  | 'freight-accept'
  | 'freight-return'
  | 'freight-deliver';
interface Options {
  root: HTMLElement;
  onClose: () => void;
  model: () => OperationsModel;
  quote: (ids: string[], days: number) => number | null;
  act: (action: OperationsAction, values: string[]) => string;
}
const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!
  );
const money = (value: number) => value.toLocaleString('de-DE') + ' CR';
const button = (action: OperationsAction, text: string, value = '', disabled = false) =>
  `<button type="button" data-op="${action}" data-value="${escape(value)}" ${disabled ? 'disabled' : ''}>${escape(text)}</button>`;
const phaseNames = {
  assembling: 'Anflug / Sammlung',
  active: 'Aktiv',
  completed: 'Abgeschlossen',
  defeated: 'Geschlagen',
  cancelled: 'Abgebrochen',
};
function blockadeMarkup(m: OperationsModel): string {
  const rows = m.blockades.orders
    .slice(-12)
    .map(
      (
        o
      ) => `<li><strong>${escape(m.names[o.locationId] ?? o.locationId)} · ${escape(m.names[o.resourceId] ?? o.resourceId)}</strong>
    <p>${phaseNames[o.phase]} · ${o.startedDay === null ? 'Dauer wartet auf Ankunft' : Math.max(0, o.startedDay + o.duration - m.blockades.day) + ' Tage verbleibend'} · ${o.removedStock} t Depotverluste · Preis: ${money(o.currentPrice)}${o.startPrice === null ? '' : ' (bei Beginn ' + money(o.startPrice) + ')'}</p>
    ${o.ownerId === 'player' && ['active', 'assembling'].includes(o.phase) ? button('cancel', 'Abbrechen · keine Erstattung', o.id) : ''}</li>`
    )
    .join('');
  return `<h3>Korsarenblockaden</h3><p>1–3 bestehende Korsaren beauftragen. Anflug und Gefechte sind real. Die Laufzeit beginnt erst mit der vollständigen Einsatzgruppe am Ziel. Gewinne sind nicht garantiert.</p>
    <label>Importhafen<select data-blockade-location>${m.locations.map((l) => `<option value="${l.id}">${escape(l.name)}</option>`).join('')}</select></label>
    <label>Importware<select data-blockade-resource></select></label>
    <label>Einsatzdauer<select data-blockade-duration><option>7</option><option selected>10</option><option>14</option></select> Tage</label>
    <fieldset><legend>Verfügbare Korsaren</legend>${m.pirates.map((p) => `<label><input type="checkbox" value="${p.id}" data-blockade-pirate> ${escape(p.name)}</label>`).join('') || 'Zurzeit keine einsatzbereiten Korsaren frei.'}</fieldset>
    <p data-blockade-quote>Wähle eine Einsatzgruppe.</p>${button('order', 'Blockade verbindlich beauftragen', '', !m.port)}
    <p data-blockade-reason class="operations-hint"></p><ul>${rows || '<li>Keine Blockadeaufträge.</li>'}</ul>
    <p>Handelshäuser · Alarm Veylan ${m.blockades.houseAlarm.veylan ?? 0}/100 · Mercator ${m.blockades.houseAlarm.mercator ?? 0}/100</p>`;
}
function supplyMarkup(m: OperationsModel) {
  return supplyDetails(m, escape, button, money);
}
function bountyMarkup(m: OperationsModel): string {
  const job = m.patrol.assignments.find((a) => a.kind === 'bounty' && a.status === 'active');
  if (job)
    return (
      button('bounty-pursue', 'Verfolgung aufnehmen', job.targetId, !m.starMap || !m.patrolShip) +
      button('bounty-cancel', 'Kopfgeldauftrag abbrechen', job.id, !m.patrolShip)
    );
  if (
    !careerTabUnlocked(m, 'bounty') ||
    m.patrol.assignments.some((a) => a.status === 'completed' || a.status === 'active')
  )
    return '';
  return `<h4>Kopfgeldaufträge</h4><p>Mit Mandat im Hafen annehmen. Ziel auf der Sternkarte verfolgen, besiegen und im zivilen Hafen abrechnen. Frist 14 Tage.</p><ul>${m.offers.map((o) => `<li>${escape(o.name)} · ${money(o.reward)} ${button('accept', 'Kopfgeld annehmen', o.targetId, !m.port || !m.patrol.mandate)}</li>`).join('') || '<li>Keine Ziele verfügbar.</li>'}</ul>`;
}
function escortMarkup(m: OperationsModel) {
  const job = m.patrol.assignments.find((a) => a.kind === 'escort' && a.status === 'active');
  const info =
    '<h4>Geleitschutz</h4><p>Frachter auf der Sternkarte insgesamt ' +
    ESCORT_SECONDS +
    ' s im Umkreis von ' +
    ESCORT_RANGE +
    ' m begleiten. Im Hafen und bei Angriffen pausiert die Zeit. Danach im zivilen Hafen abrechnen.</p>';
  if (job)
    return (
      info +
      '<p>' +
      escape(m.names[job.targetId] ?? job.targetId) +
      ' · ' +
      Math.floor(job.clearSeconds) +
      ' / ' +
      ESCORT_SECONDS +
      ' s</p>' +
      button('escort-follow', 'Frachter begleiten', job.targetId, !m.starMap) +
      button('escort-cancel', 'Geleit abbrechen', job.id)
    );
  if (
    !careerTabUnlocked(m, 'escort') ||
    m.patrol.assignments.some((a) => a.status === 'completed' || a.status === 'active')
  )
    return '';
  return (
    info +
    '<ul>' +
    ((m.escorts ?? [])
      .map(
        (o) =>
          '<li>' +
          escape(o.name) +
          ' · ' +
          money(o.reward) +
          button('escort-accept', 'Im Hafen annehmen', o.targetId, !m.port || !m.patrol.mandate) +
          '</li>'
      )
      .join('') || '<li>Kein Frachter unterwegs.</li>') +
    '</ul>'
  );
}
function dispatchMarkup(m: OperationsModel) {
  const disabled = !m.starMap || !m.patrol.mandate;
  const name = (id: string) => escape(m.names[id] ?? id);
  let html = '';
  if (careerTabUnlocked(m, 'customs') && !m.patrol.inspectionTargetId)
    html +=
      '<h4>Zollpatrouille</h4><p>Die Zentrale priorisiert auffällige Schiffe. Ein Verdacht ist kein Schmuggelnachweis.</p>' +
      button('customs', 'Verdachtskontrolle anfordern', '', !m.port || !m.patrol.mandate);
  if (careerTabUnlocked(m, 'intervention'))
    html +=
      '<h4>Notrufe</h4><p>Auf der Sternkarte eingreifen, bevor der Pirat sein Ziel erreicht.</p><ul>' +
      ((m.raids ?? [])
        .map(
          (r) =>
            '<li>' +
            name(r.targetId) +
            ' wird verfolgt von ' +
            name(r.attackerId) +
            button('intervention', 'Eingreifen', r.attackerId + '|' + r.targetId, disabled) +
            '</li>'
        )
        .join('') || '<li>Keine laufenden Notrufe.</li>') +
      '</ul>';
  if (careerTabUnlocked(m, 'pirate-hunt'))
    html +=
      '<h4>Freie Piratenjagd</h4><p>Auf der Sternkarte direkt verfolgen. Für die freie Jagd gibt es kein zusätzliches Kopfgeld.</p><ul>' +
      ((m.huntTargets ?? [])
        .map((id) => '<li>' + name(id) + button('pirate-hunt', 'Abfangen', id, disabled) + '</li>')
        .join('') || '<li>Keine freien Ziele.</li>') +
      '</ul>';
  return html;
}
function patrolMarkup(m: OperationsModel): string {
  const p = m.patrol;
  return `<h3>Patrouillendienst</h3><p>Für ein Sicherheitsmandat brauchst du ein Patrouillenschiff in einem zivilen Hafen.</p><p>${p.mandate ? 'Im Dienst' : 'Kein Mandat'} · ${p.rank} · Ruf ${p.reputation} · ${p.completed} Einsätze abgeschlossen</p>
    ${button(p.mandate ? 'resign' : 'enlist', p.mandate ? 'Dienst quittieren' : 'Sicherheitsmandat übernehmen', '', !m.port || !m.patrolShip)}
    ${!m.port ? '<p class="operations-hint">Gesperrt: zuerst an einem zivilen Hafen andocken.</p>' : !m.patrolShip ? '<p class="operations-hint">Gesperrt: ein Patrouillenschiff als aktives Schiff wählen.</p>' : ''}
    <p>Kontrollauftrag für ein reales ziviles Schiff annehmen. Auf der Sternkarte abfangen, in der lokalen Freiraumkarte beidrehen und einen Nahbereichsscan durchführen.</p><p>Durchgeführte Kontrollen: ${p.inspections}</p>
    ${p.inspectionTargetId ? `<p>KONTROLLZIEL · ${escape(m.names[p.inspectionTargetId] ?? p.inspectionTargetId)}</p>${button('inspection-intercept', 'Abfangkurs aufnehmen', '', !m.starMap)}${button('inspection-cancel', 'Kontrollauftrag abbrechen')}` : button('inspection-order', 'Kontrollauftrag anfordern', '', !m.port || !p.mandate)}
    ${p.assignments
      .slice(-6)
      .map(
        (a) =>
          `<p>${a.kind === 'military' ? 'Sektorverteidigung' : a.kind === 'route' ? 'Handelsweg sichern' : a.kind === 'escort' ? 'Geleit' : 'Piraten verfolgen'}: ${escape(m.names[a.targetId] ?? a.targetId)} · ${escape(a.status)} · ${money(a.reward)} · Frist Tag ${a.deadline}</p>${a.status === 'active' && a.kind === 'route' ? button('navigate', 'Ziel auswählen', a.targetId) : ''}`
      )
      .join('')}
    ${defenseMarkup(m, escape, button, money)}
    ${escortMarkup(m)}
    ${dispatchMarkup(m)}
    ${bountyMarkup(m)}
    ${button('reward', 'Abgeschlossenen Einsatz abrechnen', '', !m.port || !p.assignments.some((a) => a.status === 'completed'))}
    `;
}

function activeOrdersMarkup(m: OperationsModel): string {
  const blockades = m.blockades.orders
    .filter((order) => order.ownerId === 'player' && ['assembling', 'active'].includes(order.phase))
    .map(
      (order) =>
        `<li>Blockade · ${escape(m.names[order.locationId] ?? order.locationId)} · ${escape(phaseNames[order.phase])}${button('cancel', 'Abbrechen · keine Erstattung', order.id)}</li>`
    );
  if (m.supply?.active) blockades.push('<li>' + supplyMarkup(m) + '</li>');
  const patrols = m.patrol.assignments
    .filter((assignment) => ['active', 'completed'].includes(assignment.status))
    .map(
      (assignment) =>
        `<li>Patrouille · ${escape(m.names[assignment.targetId] ?? assignment.targetId)} · ${escape(assignment.status)}</li>`
    );
  const inspectionId = m.patrol.inspectionTargetId;
  if (inspectionId) {
    patrols.push(
      `<li>Kontrollauftrag · ${escape(m.names[inspectionId] ?? inspectionId)}${button('inspection-intercept', 'Abfangkurs aufnehmen', '', !m.starMap || !m.patrolShip)}</li>`
    );
  }
  const freight = m.freight?.active;
  const cargo: string[] = [];
  if (freight) {
    const destination = escape(m.names[freight.targetId] ?? freight.targetId);
    cargo.push(
      `<li>Frachtauftrag · ${freight.tons} t · Ziel: ${destination}${freight.deadline ? ' · Eilfracht bis Tag ' + freight.deadline : ''}${button('navigate', 'Kurs zum Ziel setzen', freight.targetId)}${button('freight-deliver', 'Fracht abliefern', '', !m.port || m.locationId !== freight.targetId || !shipRoleSupports(m.shipRole, 'freighter'))}</li>`
    );
  }
  return `<h3>Laufende Verpflichtungen</h3><p>Auch nach einem Schiffswechsel sichtbar.</p>
    <ul>${[...blockades, ...patrols, ...cargo].join('') || '<li>Derzeit keine laufenden Aufträge.</li>'}</ul>`;
}

function concessionMarkup(m: OperationsModel): string {
  if (m.shipRole === 'allrounder') return miningConcessionMarkup(m) + wreckConcessionMarkup(m);
  return m.shipRole === 'salvage' ? wreckConcessionMarkup(m) : miningConcessionMarkup(m);
}

function wreckConcessionMarkup(m: OperationsModel): string {
  const rows = m.wreckClaims
    .map(
      (claim) =>
        `<li><strong>${escape(claim.fieldId)} / ${escape(claim.wreckId)}</strong>
      <p>${
        claim.ownerId === 'player'
          ? 'EIGENER BERGUNGSANSPRUCH'
          : 'FREMDER BERGUNGSANSPRUCH · ' + escape(m.names[claim.ownerId] ?? claim.ownerId)
      }
      · gültig bis Tag ${claim.expiresDay}</p></li>`
    )
    .join('');
  return `<h3>Wrackregister</h3>
      <p>Registrierung erfolgt direkt am analysierten Wrack in der Bergungskarte.
      Ansprüche gelten 14 Tage und werden im Karriere-Spielstand gespeichert.</p>
      <ul>${rows || '<li>Keine aktiven Wrackansprüche.</li>'}</ul>`;
}

function miningConcessionMarkup(m: OperationsModel): string {
  const claims = [...m.claims].sort((a, b) => b.registeredDay - a.registeredDay);
  const rows = claims
    .map((claim) => {
      const isOwn = claim.ownerId === 'player';
      const resources = Object.entries(claim.oreAtRegistration)
        .map(([id, amount]) => escape(m.names[id] ?? id) + ' ~' + Math.round(amount) + ' t')
        .join(' · ');
      return `<li>
      <strong>${escape(m.names[claim.locationId] ?? claim.locationId)} / ${escape(claim.asteroidId)}</strong>
      <p>${isOwn ? 'EIGENE KONZESSION' : 'FREMDE KONZESSION · ' + escape(m.names[claim.ownerId] ?? claim.ownerId)}
      · registriert Tag ${claim.registeredDay}</p>
      <p>${resources || 'Keine gemeldeten Reserven'}</p>
      <small>Mengen entsprechen dem Registereintrag und können veraltet sein.</small>
      ${button('claim-route', 'Kurs zum Abbaugebiet setzen', claim.locationId + '|' + claim.asteroidId)}
    </li>`;
    })
    .join('');
  return `<h3>Öffentliches Konzessionsregister</h3>
    <p>Registrierte Einzelasteroiden. Fremde Konzessionen können gezielt angeflogen
    werden. Unbefugte Förderung kann zu Forderungen und Fahndungen führen.</p>
    <ul>${rows || '<li>Noch keine registrierten Konzessionen.</li>'}</ul>`;
}
function updateBlockadeReason(
  dialog: HTMLDialogElement,
  m: OperationsModel,
  cost: number | null
): void {
  const reason = dialog.querySelector('[data-blockade-reason]');
  if (reason)
    reason.textContent = !m.port
      ? 'Gesperrt: zuerst an einem zivilen Hafen andocken.'
      : cost === null
        ? 'Wähle 1–3 verfügbare Korsaren.'
        : cost > m.credits
          ? 'Gesperrt: nicht genügend Credits.'
          : 'Bereit. Beauftragte Korsaren sind dir gegenüber während des Einsatzes verbündet.';
}

function operationsTabs(m: OperationsModel): [string, string][] {
  const tabs: [string, string][] = [
    ['active', 'Laufende Aufträge'],
    ['career', 'Karriere'],
  ];
  if (m.shipRole === 'freighter') {
    tabs.push(
      ['freight', 'Frachtaufträge (' + (m.freight?.offers.length ?? 0) + ')'],
      ['supply', 'Engpasslieferungen'],
      ['blockades', 'Blockaden']
    );
  }
  if (m.shipRole === 'allrounder') {
    tabs.push(
      ['freight', 'Frachtaufträge (' + (m.freight?.offers.length ?? 0) + ')'],
      ['claims', 'Konzessionen / Wracks']
    );
  }
  if (m.shipRole === 'patrol') tabs.push(['patrol', 'Patrouille']);
  if (m.shipRole === 'mining' || m.shipRole === 'salvage')
    tabs.push(['supply', m.shipRole === 'mining' ? 'Rohstoffaufträge' : 'Materialbergung']);
  if (m.shipRole === 'mining' || m.shipRole === 'salvage')
    tabs.push(['claims', m.shipRole === 'salvage' ? 'Wrackregister' : 'Konzessionsregister']);
  return tabs;
}

function defaultOperationsTab(m: OperationsModel): string {
  const preferred =
    m.shipRole === 'freighter' ? 'freight' : m.shipRole === 'patrol' ? 'patrol' : 'supply';
  return careerTabUnlocked(m, preferred) ? preferred : 'career';
}

function operationsContent(m: OperationsModel, tab: string): string {
  switch (tab) {
    case 'career':
      return careerMarkup(m);
    case 'active':
      return activeOrdersMarkup(m);
    case 'freight':
      return freightMarkup(m, escape, button);
    case 'blockades':
      return blockadeMarkup(m);
    case 'supply':
      return supplyMarkup(m);
    case 'claims':
      return concessionMarkup(m);
    default:
      return patrolMarkup(m);
  }
}

function createOperationsSurface(root: HTMLElement) {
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

function closeOnSuccess(action: OperationsAction, message: string) {
  return (
    [
      'escort-follow',
      'pirate-hunt',
      'intervention',
      'inspection-intercept',
      'bounty-pursue',
      'navigate',
      'freight-route',
      'claim-route',
    ].includes(action) && message === 'Auftrag ausgeführt.'
  );
}
export function createOperationsPanel(options: Options): { destroy(): void } {
  const { launch, career, dialog } = createOperationsSurface(options.root);
  let tab = 'active';
  let lastRole: ShipRole | null = null;
  let message = '';
  let currentModel: OperationsModel | null = null;
  const model = () => currentModel ?? (currentModel = options.model());
  const value = (selector: string) =>
    dialog.querySelector<HTMLSelectElement>(selector)?.value ?? '';
  const pirates = () =>
    [...dialog.querySelectorAll<HTMLInputElement>('[data-blockade-pirate]:checked')].map(
      (input) => input.value
    );
  function resources() {
    const select = dialog.querySelector<HTMLSelectElement>('[data-blockade-resource]');
    if (select)
      select.innerHTML =
        model()
          .locations.find((l) => l.id === value('[data-blockade-location]'))
          ?.resources.map((r) => `<option value="${r.id}">${escape(r.name)}</option>`)
          .join('') ?? '';
  }
  function quote() {
    const cost = options.quote(pirates(), Number(value('[data-blockade-duration]')));
    const m = model();
    const label = dialog.querySelector('[data-blockade-quote]');
    if (label)
      label.textContent =
        cost === null ? 'Wähle 1–3 verfügbare Korsaren.' : 'Gesamtpreis: ' + money(cost);
    const order = dialog.querySelector<HTMLButtonElement>('[data-op="order"]');
    if (order) order.disabled = !m.port || cost === null || cost > m.credits;
    updateBlockadeReason(dialog, m, cost);
  }
  function render() {
    currentModel = options.model();
    const m = currentModel;
    const tabs = operationsTabs(m);
    if (lastRole !== m.shipRole && tab !== 'career') tab = defaultOperationsTab(m);
    lastRole = m.shipRole;
    if (!tabs.some(([id]) => id === tab) || !careerTabUnlocked(m, tab))
      tab = defaultOperationsTab(m);
    dialog.innerHTML = `<header><h2>${tab === 'career' ? 'Karriere' : 'Aufträge & Konzessionen'}</h2><button type="button" data-close>Schließen</button></header><p>${money(m.credits)} · Tag ${m.blockades.day}</p>
      <nav>${tabs.map(([id, label]) => careerTabMarkup(m, tab, id, label)).join('')}</nav>
      ${message ? `<p role="status">${escape(message)}</p>` : ''}<section>${operationsContent(m, tab)}</section>`;
    resources();
    quote();
  }
  const open = (showCareer: boolean): void => {
    currentModel = options.model();
    lastRole = currentModel.shipRole;
    tab = showCareer ? 'career' : defaultOperationsTab(currentModel);
    render();
    if (!dialog.open) dialog.showModal();
  };
  launch.onclick = () => open(false);
  career.onclick = () => open(true);
  dialog.onclose = options.onClose;
  dialog.onchange = (event) => {
    if ((event.target as HTMLElement).matches('[data-blockade-location]')) resources();
    quote();
  };
  dialog.onclick = (event) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!target) return;
    if (target.hasAttribute('data-close')) {
      dialog.close();
      return;
    }
    if (target.dataset.tab) {
      if (target.disabled || !careerTabUnlocked(options.model(), target.dataset.tab)) return;
      tab = target.dataset.tab;
      render();
      return;
    }
    const action = target.dataset.op as OperationsAction | undefined;
    if (!action) return;
    let values = [target.dataset.value ?? ''];
    if (action === 'order')
      values = [
        value('[data-blockade-location]'),
        value('[data-blockade-resource]'),
        value('[data-blockade-duration]'),
        ...pirates(),
      ];

    message = options.act(action, values);
    if (closeOnSuccess(action, message)) {
      dialog.close();
      return;
    }
    render();
  };
  return {
    destroy() {
      dialog.remove();
      launch.remove();
      career.remove();
    },
  };
}
