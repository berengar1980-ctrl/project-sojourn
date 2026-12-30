import type { ShipRole } from '../../core/ship-types';
import {
  careerTabUnlocked,
  currentCareerLevel,
  requiredCareerLevel,
  type CareerAccessModel,
} from '../../core/career-access';

export { careerTabUnlocked, requiredCareerLevel } from '../../core/career-access';

type Readiness = 'available' | 'partial' | 'planned';
type OrderTab = 'supply' | 'freight' | 'blockades' | 'claims' | 'patrol';

interface CareerStage {
  readonly id: string;
  readonly title: string;
  readonly activity: string;
  readonly condition: string;
  readonly readiness: Readiness;
  readonly tab?: OrderTab;
}

interface CareerPath {
  readonly title: string;
  readonly stages: readonly CareerStage[];
}

function stage(
  id: string,
  title: string,
  activity: string,
  condition: string,
  readiness: Readiness,
  tab?: OrderTab
): CareerStage {
  return { id, title, activity, condition, readiness, ...(tab ? { tab } : {}) };
}

const paths: Record<ShipRole, CareerPath> = {
  allrounder: {
    title: 'Ziviler Allrounder',
    stages: [
      stage(
        'starter',
        'Unabhängiger Pilot',
        'Freier Handel, Erzabbau und Wrackbergung',
        'Kostenloses Startschiff',
        'available',
        'claims'
      ),
      stage(
        'freight',
        'Auftragspilot',
        'Einfache Frachtaufträge und Bergungssignale',
        'Karriererang 2',
        'available',
        'freight'
      ),
      stage(
        'specialize',
        'Spezialisierung',
        'Für größere Ladungen und spezialisierte Karriereaufträge ein entsprechendes Schiff erwerben',
        'Schiff in der Werft erwerben',
        'available'
      ),
    ],
  },
  freighter: {
    title: 'Handelskarriere',
    stages: [
      stage(
        'trade',
        'Unabhängiger Händler',
        'Freier Warenhandel · Markt und Systemmarkt',
        'Einstieg',
        'available'
      ),
      stage(
        'freight',
        'Vertragshändler',
        'Kommerzielle Frachtaufträge und Ablieferung',
        '5 profitable Handelsgeschäfte',
        'available',
        'freight'
      ),
      stage(
        'special-freight',
        'Spezialfrachtführer',
        'Frachtnotrufe, Sondertransporte und erhöhte Risiken',
        '5 abgeschlossene Frachtaufträge',
        'available',
        'freight'
      ),
      stage(
        'house',
        'Vertragspartner',
        'Handelsmandate, Handelshausruf und exklusive Verträge',
        'Noch offen',
        'available',
        'freight'
      ),
      stage(
        'intel',
        'Handelsagent',
        'Marktinformationen und bezahlte Informanten',
        'Noch offen',
        'available',
        'freight'
      ),
      stage(
        'strategy',
        'Handelsstratege',
        'Engpässe auf eigene Rechnung beliefern und optional Blockaden beauftragen',
        'Noch offen',
        'available',
        'supply'
      ),
      stage(
        'expedition',
        'Expeditionslogistiker',
        'Zwei Außenposten in Folge mit verschiedenen Waren versorgen',
        'Noch offen',
        'available',
        'supply'
      ),
    ],
  },
  mining: {
    title: 'Bergbaukarriere',
    stages: [
      stage(
        'mining',
        'Freier Prospektor',
        'Asteroiden scannen, Erz fördern und verkaufen',
        'Einstieg',
        'available'
      ),
      stage(
        'ore-orders',
        'Rohstofflieferant',
        'Gezielte Beschaffungsaufträge und seltene Erze',
        '5 erfolgreiche Abbaufahrten',
        'available',
        'supply'
      ),
      stage(
        'claims',
        'Konzessionsnehmer',
        'Eigene Abbaurechte, Fremdabbau und Rechtsregister',
        '5 Rohstoffaufträge',
        'available',
        'claims'
      ),
      stage(
        'prospecting',
        'Feldprospektor',
        'Neue Vorkommen und gefährliche Abbaugebiete',
        'Noch offen',
        'available',
        'supply'
      ),
      stage(
        'deep-mining',
        'Tiefenbergbauer',
        'Erzproben unterhalb der halben Lagerkapazität gewinnen',
        'Noch offen',
        'available',
        'supply'
      ),
      stage(
        'claim-strategy',
        'Konzessionsstratege',
        'Mehrere eigene Konzessionen im selben Feld bewirtschaften',
        'Noch offen',
        'available',
        'supply'
      ),
      stage(
        'mining-expedition',
        'Expeditionsbergbauer',
        'In zwei gefährlichen Feldern je zwei Erzsorten beproben',
        'Noch offen',
        'available',
        'supply'
      ),
    ],
  },
  salvage: {
    title: 'Bergungskarriere',
    stages: [
      stage(
        'salvage',
        'Freier Berger',
        'Wracks scannen, Material bergen und verkaufen',
        'Einstieg',
        'available'
      ),
      stage(
        'salvage-orders',
        'Vertragsberger',
        'Gezielte Bergungen und Wrackansprüche · Ereignisse',
        '5 erfolgreiche Bergungen',
        'available',
        'claims'
      ),
      stage(
        'relics',
        'Reliktjäger',
        'Flugschreiber auslesen, das verborgene Archiv orten und ein modifiziertes Modul bergen',
        '5 Bergungsaufträge',
        'available'
      ),
      stage(
        'repair',
        'Havarie- und Rettungsdienst',
        'Notrufe untersuchen, Schiffe reparieren oder abschleppen und Besatzungen evakuieren',
        'Noch offen',
        'available'
      ),
      stage(
        'pod-recovery',
        'Rettungskapseln bergen',
        'Eine Kapsel im laufenden Gefecht zweier Flotten bergen und die Überlebenden in Sicherheit bringen',
        'Noch offen',
        'available'
      ),
      stage(
        'emergency-salvage',
        'Notberger',
        'Mit bis zu drei Crewmitgliedern ein instabiles Schiff entern, Komponenten bergen und rechtzeitig evakuieren',
        'Noch offen',
        'available'
      ),
      stage(
        'salvage-expedition',
        'Expeditionsberger',
        'Die Spur einer verschollenen Expedition über zwei Wrackfelder verfolgen',
        'Noch offen',
        'available',
        'supply'
      ),
    ],
  },
  patrol: {
    title: 'Sicherheitskarriere',
    stages: [
      stage(
        'patrol',
        'Hilfspatrouille',
        'Kontrollaufträge · Abfangen · Nahbereichsscan',
        'Einstieg',
        'available',
        'patrol'
      ),
      stage(
        'pirate-hunt',
        'Abfangpilot',
        'Auf der Sternkarte freie Piratenziele verfolgen und abfangen',
        'Noch offen',
        'available',
        'patrol'
      ),
      stage(
        'intervention',
        'Interventionspilot',
        'Piraten vor dem Angriff auf ein Zivilschiff abfangen',
        'Noch offen',
        'available',
        'patrol'
      ),
      stage(
        'customs',
        'Zollpatrouille',
        'Verdachtsbasierte Kontrollen und Schmuggelbekämpfung',
        'Noch offen',
        'available',
        'patrol'
      ),
      stage(
        'bounty',
        'Kopfgeldjäger',
        'Gezielte Kopfgeldaufträge auf reale Piratenschiffe',
        'Noch offen',
        'available',
        'patrol'
      ),
      stage(
        'escort',
        'Geleitführer',
        'Einen reisenden Frachter begleiten und bei Überfällen eingreifen',
        'Noch offen',
        'available',
        'patrol'
      ),
      stage(
        'military',
        'Sektorverteidiger',
        'Einen Piraten besiegen und den Orbit eines Handelshafens sichern',
        'Noch offen',
        'available',
        'patrol'
      ),
    ],
  },
};

export function careerPath(role: ShipRole): CareerPath {
  return paths[role];
}

export const careerLockIcon =
  '<svg class="career-lock" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="3" y="7" width="10" height="7" rx="1"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/></svg>';

function escapeAttribute(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!
  );
}

export function careerTabMarkup(
  m: CareerAccessModel,
  selected: string,
  id: string,
  label: string
): string {
  const locked = !careerTabUnlocked(m, id);
  const required = requiredCareerLevel(m.shipRole, id);
  const title = locked ? 'Freischaltung ab Rang ' + required : label;
  const disabled = locked ? 'disabled aria-disabled="true"' : '';
  const suffix = locked ? ' · Rang ' + required : '';
  return `<button type="button" data-tab="${escapeAttribute(id)}" aria-pressed="${selected === id}" title="${escapeAttribute(title)}" ${disabled}>${locked ? careerLockIcon : ''}${escapeAttribute(label)}${suffix}</button>`;
}

interface CareerRegisterModel extends CareerAccessModel {
  readonly patrol: {
    readonly completed: number;
    readonly mandate: boolean;
    readonly rank: string;
    readonly reputation: number;
  };
  readonly freight?: {
    readonly offers: readonly { readonly signal: boolean }[];
    readonly reputation: { readonly veylan: number; readonly mercator: number };
  };
  readonly claims: readonly { readonly ownerId: string }[];
  readonly wreckClaims: readonly { readonly ownerId: string }[];
  readonly underworldContact?: boolean;
}

const labels: Record<Readiness, string> = {
  available: 'Mechanik vorhanden',
  partial: 'Teilweise vorhanden',
  planned: 'In Vorbereitung',
};

function careerStatistics(m: CareerRegisterModel): string {
  switch (m.shipRole) {
    case 'allrounder':
      return `<span>Eigene Konzessionen <b>${m.claims.filter((c) => c.ownerId === 'player').length}</b></span><span>Eigene Wrackansprüche <b>${m.wreckClaims.filter((c) => c.ownerId === 'player').length}</b></span>`;
    case 'freighter':
      return `<span>Frachtangebote <b>${m.freight?.offers.filter((o) => !o.signal).length ?? 0}</b></span><span>Veylan / Mercator <b>${m.freight?.reputation.veylan ?? 0} / ${m.freight?.reputation.mercator ?? 0}</b></span>`;
    case 'mining':
      return `<span>Eigene Konzessionen <b>${m.claims.filter((c) => c.ownerId === 'player').length}</b></span>`;
    case 'salvage':
      return `<span>Eigene Wrackansprüche <b>${m.wreckClaims.filter((c) => c.ownerId === 'player').length}</b></span>`;
    case 'patrol':
      return patrolStatistics(m.patrol);
  }
}

function patrolStatistics(patrol: CareerRegisterModel['patrol']): string {
  const next = patrol.completed < 3 ? 3 : patrol.completed < 10 ? 10 : null;
  const progress =
    next === null
      ? 'Höchster bisheriger Dienstgrad'
      : `<progress value="${patrol.completed}" max="${next}"></progress> ${patrol.completed} / ${next} bis zum nächsten Dienstgrad`;
  return `<span>Dienstgrad <b>${patrol.rank}</b></span><span>Abgerechnete Einsätze <b>${patrol.completed}</b></span><span>Sicherheitsruf <b>${patrol.reputation}</b></span><span>${patrol.mandate ? 'Mandat aktiv' : 'Kein Mandat'} · ${progress}</span>`;
}

function stageMarkup(s: CareerStage, index: number, level: number): string {
  const required = index + 1;
  const unlocked = level >= required && s.readiness !== 'planned';
  const status = unlocked
    ? 'Freigeschaltet'
    : 'Gesperrt · Rang ' + String(required).padStart(2, '0');
  const link =
    s.tab && unlocked ? `<button type="button" data-tab="${s.tab}">Funktion öffnen</button>` : '';
  return `<details class="career-stage career-stage--${s.readiness} ${unlocked ? 'career-stage--unlocked' : 'career-stage--locked'}" ${index === level - 1 || index === level ? 'open' : ''}>
    <summary><span class="career-index">${String(required).padStart(2, '0')}</span><span><strong>${s.title}</strong><small>${s.activity}</small></span><span class="career-readiness">${unlocked ? '' : careerLockIcon}${status}<small>${labels[s.readiness]}</small></span></summary>
    <div class="career-stage-detail"><p>Voraussetzung: ${s.condition}</p>${link}</div>
  </details>`;
}

function confidentialMarkup(m: CareerRegisterModel): string {
  if (m.shipRole !== 'freighter') return '';
  return m.underworldContact
    ? '<aside class="career-confidential"><strong>VERTRAULICH // UNTERWELT</strong><p>Schmuggel, verdeckter Frachtraum und Schutzbriefe · Schmuggelbereich im Hafen.</p>Optionaler Zweig; kein Pflichtfortschritt.</aside>'
    : '<aside class="career-confidential"><strong>VERTRAULICHE GESCHÄFTSKONTAKTE</strong><p>Weitere Möglichkeiten ergeben sich im Verlauf deiner Tätigkeit.</p></aside>';
}

export function careerMarkup(m: CareerRegisterModel): string {
  const path = careerPath(m.shipRole);
  const level = Math.min(currentCareerLevel(m), path.stages.length);
  const next = path.stages[level];
  return `<section class="career-register"><header class="career-heading"><div><small>SOJOURN // BERUFSREGISTER</small><h3>${path.title}</h3><span>${path.stages[level - 1]!.title} · Rang ${String(level).padStart(2, '0')} / ${String(path.stages.length).padStart(2, '0')}</span></div></header>
    <div class="career-statistics">${careerStatistics(m)}</div>
    <aside class="career-next"><small>NÄCHSTER MEILENSTEIN</small><strong>${next?.title ?? 'Höchste Stufe erreicht'}</strong><p>${next?.condition ?? 'Alle Karrierestufen erreicht.'}</p><small>Der automatische Aufstieg ist noch nicht aktiv. Die Bedingungen sind vorläufig. Der Testrang gilt nur für diese Sitzung. Gesperrte Funktionen bleiben als Vorschau sichtbar.</small></aside>
    <p class="career-legend">LAUFBAHN // Vorhanden · Teilweise · In Vorbereitung</p>
    <div class="career-stages">${path.stages.map((s, i) => stageMarkup(s, i, level)).join('')}</div>
    ${confidentialMarkup(m)}
  </section>`;
}
