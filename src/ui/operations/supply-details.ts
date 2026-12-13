import { currentSite } from '../../systems/operations/expedition-orders';
import type { ShipRole } from '../../core/ship-types';
import type { FreightContractService } from '../../systems/operations/freight-contract-service';
type OperationsAction = 'navigate' | 'supply-accept' | 'supply-deliver' | 'supply-cancel';
interface OperationsModel {
  shipRole: ShipRole;
  port: boolean;
  locationId: string | null;
  names: Record<string, string>;
  supply?: ReturnType<FreightContractService['supplyBoard']> | undefined;
  freight?: ReturnType<FreightContractService['snapshot']>;
}
import type { SupplyOrder } from '../../systems/operations/freight-contract-checkpoint';

type Button = (
  action: OperationsAction,
  text: string,
  value?: string,
  disabled?: boolean
) => string;
type Name = (id: string) => string;
function description(s: SupplyOrder, name: Name) {
  if (s.trail) {
    const site = name(currentSite(s)!);
    if (s.role === 'mining')
      return (
        'Expeditionsbergbau · ' +
        name(s.trail.first) +
        ' → ' +
        name(s.trail.second) +
        ' · Je zwei verschiedene Erzsorten scannen und fördern. Keine fremden Konzessionen. Bericht an ' +
        name(s.targetId)
      );
    const task =
      s.collected === 0
        ? 'Aus einem Container Material bergen, um das Manifest zu finden'
        : 'Aus zwei verschiedenen Wracksektionen Material oder aus einer Sektion ein Modul bergen';
    return (
      'Verschollene Expedition · ' +
      site +
      ' · ' +
      task +
      '. Fremde Ansprüche meiden. Bericht an ' +
      name(s.targetId)
    );
  }
  if (s.chain) {
    const next = s.chain.next;
    return (
      'Expeditionslogistik · ' +
      s.chain.leg +
      '/2 · ' +
      s.tons +
      ' t ' +
      name(s.resourceId) +
      ' → ' +
      name(s.targetId) +
      (next
        ? ' · danach ' +
          next.tons +
          ' t ' +
          name(next.resourceId) +
          ' → ' +
          name(next.targetId) +
          ' für weitere ' +
          next.reward +
          ' CR'
        : ' · Abschlussbonus enthalten')
    );
  }
  const w = s.work;
  if (!w) return s.tons + ' t ' + name(s.resourceId) + ' → ' + name(s.targetId);
  const mission = {
    prospecting: 'Feldvermessung · vier verschiedene erzhaltige Asteroiden im Nahbereich scannen',
    'deep-mining':
      'Tiefenprobe · Asteroiden scannen, dann 3 t aus der unteren Hälfte der Vorkommen fördern. Fremde Konzessionen zählen nicht.',
    'claim-strategy':
      'Konzessionen · Asteroiden scannen, eigene Abbaurechte sichern und 10 t abbauen. Pro Asteroid zählen maximal 5 t',
  }[w.kind];
  return (
    name(w.fieldId) +
    ' · ' +
    mission +
    ' · Bericht an ' +
    name(s.targetId) +
    '. Erz bleibt an Bord.'
  );
}

function progress(s: SupplyOrder & { aboard: number }, name: Name) {
  if (s.trail) {
    if (s.collected === s.tons) return 'Bericht vollständig';
    const site = currentSite(s)!;
    const samples = s.trail.samples
      .filter((key) => key.startsWith(site + '|'))
      .map((key) => name(key.slice(site.length + 1)));
    return (
      'Ziel · ' +
      name(site) +
      ' · ' +
      s.collected +
      ' / ' +
      s.tons +
      (samples.length ? ' · ' + samples.join(', ') : '')
    );
  }
  if (s.work)
    return (
      'Fortschritt ' +
      s.collected +
      ' / ' +
      s.tons +
      (s.work.kind === 'prospecting' ? ' Scans' : ' t')
    );
  const origin =
    s.role === 'freighter'
      ? ''
      : (s.role === 'mining' ? 'Gefördert ' : 'Geborgen ') + s.collected + ' / ' + s.tons + ' t · ';
  return origin + 'An Bord ' + s.aboard + ' t';
}
function readyForDelivery(s: SupplyOrder & { aboard: number }) {
  return (
    (s.role === 'freighter' || s.collected >= s.tons) &&
    (!!s.work || !!s.trail || s.aboard >= s.tons)
  );
}
export function supplyDetails(
  m: OperationsModel,
  escape: Name,
  button: Button,
  money: (n: number) => string
) {
  const name = (id: string) => escape(m.names[id] ?? id);
  const s = m.supply?.active;
  if (s) {
    const ready = readyForDelivery(s);
    const site = currentSite(s);
    const field = site && !ready ? button('navigate', 'Einsatzgebiet auswählen', site) : '';
    return (
      '<h4>' +
      description(s, name) +
      '</h4><p>' +
      progress(s, name) +
      ' · bis Tag ' +
      s.deadline +
      ' · ' +
      money(s.reward) +
      '</p>' +
      field +
      button('navigate', 'Zielhafen auswählen', s.targetId) +
      button(
        'supply-deliver',
        s.work || s.trail ? 'Bericht abgeben' : 'Abgeben',
        s.id,
        !ready || m.shipRole !== s.role || !m.port || m.locationId !== s.targetId
      ) +
      button('supply-cancel', 'Auftrag abbrechen', s.id)
    );
  }
  if (m.freight?.active) return '<p>Zuerst die laufende Fracht abliefern.</p>';
  const rows = m.supply?.offers
    .map(
      (o) =>
        '<li><strong>' +
        description(o, name) +
        '</strong><p>Bis Tag ' +
        o.deadline +
        ' · ' +
        money(o.reward) +
        '</p>' +
        button('supply-accept', 'Annehmen', o.id + '|' + o.reward, !m.port) +
        '</li>'
    )
    .join('');
  const title =
    m.shipRole === 'freighter'
      ? 'Engpasslieferungen'
      : m.shipRole === 'mining'
        ? 'Rohstoff- und Feldaufträge'
        : 'Materialbergung';
  const hint =
    m.shipRole === 'freighter'
      ? 'Ware auf eigene Rechnung beschaffen. Einkaufspreis und Flugkosten von der Vergütung abziehen.'
      : 'Für Lieferungen zählt nur selbst nach Annahme abgebautes oder geborgenes Material. Die Vergütung enthält den Warenwert.';
  return (
    '<h3>' +
    title +
    '</h3><p>In einem zivilen Hafen annehmen. ' +
    hint +
    '</p><ul>' +
    (rows || '<li>Kein Bedarf gemeldet.</li>') +
    '</ul>'
  );
}
