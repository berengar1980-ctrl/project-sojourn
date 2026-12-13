import { careerTabUnlocked, type CareerAccessModel } from '../../core/career-access';
import type { FreightContractService } from '../../systems/operations/freight-contract-service';

interface FreightMarkupModel extends CareerAccessModel {
  readonly freight?: ReturnType<FreightContractService['snapshot']>;
  readonly supply?: ReturnType<FreightContractService['supplyBoard']> | undefined;
  readonly names: Record<string, string>;
  readonly locationId: string | null;
  readonly port: boolean;
}

const factions = { veylan: 'Veylan', mercator: 'Mercator', independent: 'Unabhängig' };
type FreightAction =
  | 'freight-house'
  | 'freight-intel'
  | 'navigate'
  | 'freight-route'
  | 'freight-accept'
  | 'freight-return'
  | 'freight-deliver';
type Button = (action: FreightAction, text: string, value?: string, disabled?: boolean) => string;

export function freightMarkup(
  m: FreightMarkupModel,
  escape: (text: string) => string,
  button: Button
): string {
  const intel = intelMarkup(m, escape, button);
  if (m.supply?.active)
    return (
      intel +
      '<p>Zuerst den Beschaffungsauftrag unter „Laufende Aufträge“ abschließen oder abbrechen.</p>'
    );
  const f = m.freight;
  if (!f) return '<p>Keine Frachtaufträge verfügbar.</p>';
  const name = (id: string) => escape(m.names[id] ?? id);
  const active = f.active;
  const contract = active
    ? `<h4>${active.mandate ? 'Hausmandat' : 'Übernommene Fracht'} · ${factions[active.faction]}</h4>
      <p>${active.tons} t ${name(active.resourceId)} · Ziel: ${name(active.targetId)}
      · Prämie: ${active.reward} CR${active.deadline ? ' · Eilfracht bis Tag ' + active.deadline + ' · danach halbe Prämie' : ''}</p>
      ${active.kind === 'contract' ? button('freight-return', 'Bei ' + name(active.sourceId) + ' ohne Prämie zurückgeben', '', !m.port || m.locationId !== active.sourceId) : ''}
      <p>Verkauf von Auftragsfracht gilt sofort als Diebstahl.</p>
      ${button('navigate', 'Kurs zum Ziel setzen', active.targetId)}
      ${button('freight-deliver', 'Fracht abliefern', '', !m.port || m.locationId !== active.targetId)}`
    : '<p>Keine aktive Fracht. Ein Auftrag gleichzeitig.</p>';
  const rows = [...f.offers]
    .sort((a, b) => {
      const local = Number(b.sourceId === m.locationId) - Number(a.sourceId === m.locationId);
      return Number(b.signal) - Number(a.signal) || local;
    })
    .map((offer) => {
      const here = m.locationId === offer.sourceId;
      const detail = offer.signal
        ? 'Verschlüsselter Frachtnotruf · Auftraggeber unbekannt'
        : `${factions[offer.faction!]} · ${offer.tons} t ${name(offer.resourceId!)}
        → ${name(offer.targetId!)} · ${offer.reward} CR${offer.deadline ? ' · Eilfracht bis Tag ' + offer.deadline + ' · danach halbe Prämie' : ''}`;
      const house =
        offer.faction &&
        !offer.signal &&
        !offer.deadline &&
        offer.faction !== 'independent' &&
        careerTabUnlocked({ shipRole: 'freighter', careerLevel: m.careerLevel ?? 1 }, 'house')
          ? button(
              'freight-house',
              'Hausmandat übernehmen',
              offer.id,
              !here || !m.port || Boolean(active) || f.reputation[offer.faction] < 0
            )
          : '';
      return `<li><strong>${name(offer.sourceId)}</strong><p>${detail}</p>
      ${button('freight-route', 'Kurs setzen', offer.id)}
      ${button('freight-accept', offer.signal ? 'Signal untersuchen' : 'Fracht übernehmen', offer.id, !here || (!offer.signal && (!m.port || Boolean(active))))}${house}</li>`;
    })
    .join('');
  const outcome = f.lastOutcome
    ? `<p>Letzter Einsatz: ${({ delivered: 'Abgeliefert', stolen: 'Diebstahl', lost: 'Verloren', ambush: 'Hinterhalt', late: 'Verspätet · halbe Prämie', returned: 'Zurückgegeben' } as const)[f.lastOutcome]}</p>`
    : '';
  return `<h3>Frachtaufträge &amp; Notsignale · ${f.offers.length} Angebote</h3>
    <p>Am Abholort andocken und Fracht übernehmen. Notsignale im Orbit untersuchen.</p>
    <p>Ruf · Veylan ${f.reputation.veylan} · Mercator ${f.reputation.mercator}</p>
    ${careerTabUnlocked({ shipRole: 'freighter', careerLevel: m.careerLevel ?? 1 }, 'house') ? '<p>Hausmandat ab neutralem Ruf · 20–40 % höhere Prämie je nach Ruf. Doppelte Rufänderung bei Lieferung und Diebstahl. Rückgabe kostet 5 Rufpunkte.</p>' : ''}
    ${intel}${outcome}${contract}<ul>${rows || '<li>Keine neuen Angebote.</li>'}</ul>`;
}

function intelMarkup(m: FreightMarkupModel, escape: (s: string) => string, button: Button) {
  if (!careerTabUnlocked({ shipRole: 'freighter', careerLevel: m.careerLevel ?? 1 }, 'intel'))
    return '';
  const intel = m.freight?.intel;
  if (!intel)
    return (
      '<h4>Informant</h4><p>Preisvergleich und Echtheit von Frachtnotrufen bis zum nächsten Angebotswechsel.</p>' +
      button('freight-intel', 'Auskunft kaufen · 200 CR', '', !m.port)
    );
  const strategy = careerTabUnlocked(m, 'supply');
  const r = strategy ? intel.route : intel.trade;
  const name = (id: string) => escape(m.names[id] ?? id);
  const signal =
    intel.signal === 'trap'
      ? 'Warnung · Hinterhalt'
      : intel.signal === 'distress'
        ? 'Notruf bestätigt'
        : 'Kein offenes Signal';
  return (
    '<h4>Informant · bis Tag ' +
    intel.until +
    '</h4><p>' +
    signal +
    '</p>' +
    (r
      ? '<p>' +
        r.tons +
        ' t ' +
        name(r.resourceId) +
        ' · ' +
        name(r.from) +
        ' → ' +
        name(r.to) +
        (strategy ? ' · Engpassauftrag · geschätzt ' : ' · Freier Handel · geschätzt ') +
        (strategy ? r.margin : r.tradeMargin) +
        ' CR vor Flugkosten</p>' +
        button('navigate', 'Einkaufshafen auswählen', r.from)
      : '<p>Keine passende Engpassroute.</p>')
  );
}
