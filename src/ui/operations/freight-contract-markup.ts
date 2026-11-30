import type { OperationsAction, OperationsModel } from './operations-panel';

const factions = { veylan: 'Veylan', mercator: 'Mercator', independent: 'Unabhängig' };
type Button = (action: OperationsAction, text: string, value?: string, disabled?: boolean) => string;

export function freightMarkup(m: OperationsModel, escape: (text: string) => string, button: Button): string {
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
  const rows = f.offers.map((offer) => {
    const here = m.locationId === offer.sourceId;
    const detail = offer.signal
      ? 'Verschlüsselter Frachtnotruf · Auftraggeber unbekannt'
      : `${factions[offer.faction!]} · ${offer.tons} t ${name(offer.resourceId!)}
        → ${name(offer.targetId!)} · ${offer.reward} CR`;
    return `<li><strong>${name(offer.sourceId)}</strong><p>${detail}</p>
      ${button('freight-route', 'Kurs setzen', offer.id)}
      ${button('freight-accept', offer.signal ? 'Signal untersuchen' : 'Fracht übernehmen',
        offer.id, !here || (!offer.signal && (!m.port || Boolean(active))))}</li>`;
  }).join('');
  return `<h3>Frachtaufträge &amp; Notsignale</h3>
    <p>Ruf · Veylan ${f.reputation.veylan} · Mercator ${f.reputation.mercator}</p>
    ${contract}<ul>${rows || '<li>Keine neuen Angebote.</li>'}</ul>`;
}
