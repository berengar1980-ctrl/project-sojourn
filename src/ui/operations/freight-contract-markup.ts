import type { FreightContractService } from '../../systems/operations/freight-contract-service';

interface FreightMarkupModel {
  readonly freight?: ReturnType<FreightContractService['snapshot']>;
  readonly names: Record<string, string>;
  readonly locationId: string | null;
  readonly port: boolean;
}

const factions = { veylan: 'Veylan', mercator: 'Mercator', independent: 'Unabhängig' };
type FreightAction = 'navigate' | 'freight-route' | 'freight-accept' | 'freight-deliver';
type Button = (action: FreightAction, text: string, value?: string, disabled?: boolean) => string;

export function freightMarkup(
  m: FreightMarkupModel,
  escape: (text: string) => string,
  button: Button
): string {
  const f = m.freight;
  if (!f) return '<p>Keine Frachtaufträge verfügbar.</p>';
  const name = (id: string) => escape(m.names[id] ?? id);
  const active = f.active;
  const contract = active
    ? `<h4>Übernommene Fracht · ${factions[active.faction]}</h4>
      <p>${active.tons} t ${name(active.resourceId)} · Ziel: ${name(active.targetId)}
      · Prämie: ${active.reward} CR</p>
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
        → ${name(offer.targetId!)} · ${offer.reward} CR`;
      return `<li><strong>${name(offer.sourceId)}</strong><p>${detail}</p>
      ${button('freight-route', 'Kurs setzen', offer.id)}
      ${button('freight-accept', offer.signal ? 'Signal untersuchen' : 'Fracht übernehmen', offer.id, !here || (!offer.signal && (!m.port || Boolean(active))))}</li>`;
    })
    .join('');
  const outcome = f.lastOutcome
    ? `<p>Letzter Einsatz: ${({ delivered: 'Abgeliefert', stolen: 'Diebstahl', lost: 'Verloren', ambush: 'Hinterhalt' } as const)[f.lastOutcome]}</p>`
    : '';
  return `<h3>Frachtaufträge &amp; Notsignale · ${f.offers.length} Angebote</h3>
    <p>Am Abholort andocken und Fracht übernehmen. Notsignale im Orbit untersuchen.</p>
    <p>Ruf · Veylan ${f.reputation.veylan} · Mercator ${f.reputation.mercator}</p>
    ${outcome}${contract}<ul>${rows || '<li>Keine neuen Angebote.</li>'}</ul>`;
}
