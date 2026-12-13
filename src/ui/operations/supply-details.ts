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

function progress(s: SupplyOrder & { aboard: number }) {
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
export function supplyDetails(
  m: OperationsModel,
  escape: Name,
  button: Button,
  money: (n: number) => string
) {
  const name = (id: string) => escape(m.names[id] ?? id);
  const s = m.supply?.active;
  if (s) {
    const ready =
      (s.role === 'freighter' || s.collected >= s.tons) &&
      (s.work !== undefined || s.aboard >= s.tons);
    const field =
      s.work && !ready ? button('navigate', 'Abbaugebiet auswählen', s.work.fieldId) : '';
    return (
      '<h4>' +
      description(s, name) +
      '</h4><p>' +
      progress(s) +
      ' · bis Tag ' +
      s.deadline +
      ' · ' +
      money(s.reward) +
      '</p>' +
      field +
      button('navigate', 'Zielhafen auswählen', s.targetId) +
      button(
        'supply-deliver',
        s.work ? 'Bericht abgeben' : 'Abgeben',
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
