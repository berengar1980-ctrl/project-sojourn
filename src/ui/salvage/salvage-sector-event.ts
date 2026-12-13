import { decodedRecorders } from '../../systems/salvage/relic-hunt';
import type { PvPMapCamera } from '../combat/pvp-map-camera';
import type { SalvageSpaceViewModel } from '../../features/salvage/salvage-space-view-model';
import {
  distressTowWithinRange,
  DISTRESS_TOW_ATTACH_RANGE,
} from '../../systems/salvage/distress-tow-physics';

function diagnosisAction(model: SalvageSpaceViewModel): string {
  const wreck = model.wrecks[0];
  const diagnosing = model.phase === 'diagnosing';
  const approaching = model.phase === 'approaching' && !!wreck?.isWorkTarget;
  const busy = model.phase !== 'idle';
  const progress = Math.round((model.operationProgress ?? 0) * 100);
  let caption = 'TECHNISCHE DIAGNOSE';
  if (diagnosing) caption = 'TECHNISCHE DIAGNOSE · ' + progress + ' %';
  else if (approaching) caption = 'ANFLUG ZUR DIAGNOSE';
  else if (!model.scanAvailable) caption = 'SCANSYSTEM FEHLT';
  else if (busy) caption = 'VORGANG LÄUFT';
  const disabled = busy || !model.scanAvailable ? ' disabled' : '';
  return `<button type="button" data-distress-action="diagnose"${disabled}>${caption}</button>`;
}

function distressActions(model: SalvageSpaceViewModel): string {
  const stage = model.sectorEvent?.distressStage ?? 'approach';
  if (stage === 'approach') return diagnosisAction(model);
  const wreck = model.wrecks[0];
  const towInRange = !!wreck && distressTowWithinRange(model.ship.position, wreck.position);
  const towButton = towInRange
    ? '<button type="button" data-distress-action="tow">ABSCHLEPPEN</button>'
    : '<button type="button" data-distress-action="tow" disabled title="Zuerst den Havaristen anfliegen">GREIFHAKEN AUSSER REICHWEITE</button>';
  const towHint = towInRange
    ? ''
    : `<span>ANFLUG ERFORDERLICH · GREIFHAKENREICHWEITE ${DISTRESS_TOW_ATTACH_RANGE} m</span>`;
  const evacuate = '<button type="button" data-distress-action="evacuate">EVAKUIEREN</button>';
  if (
    (stage === 'diagnosed' || stage === 'tow_required') &&
    ['coolant', 'hull_breach', 'total_loss'].includes(model.sectorEvent?.distressDamage ?? '')
  )
    return evacuate;
  if (stage === 'diagnosed') {
    return [
      model.sectorEvent?.distressCanRepair
        ? '<button type="button" data-distress-action="repair">NOTREPARATUR</button>'
        : towButton + towHint,
      evacuate,
    ].join('');
  }
  if (stage === 'tow_required') return towButton + evacuate + towHint;
  if (stage === 'towing') {
    return '<span class="port-positive">SCHLEPPEN VORBEREITET · ZUM MARKIERTEN KARTENAUSGANG FLIEGEN</span>';
  }
  if (stage === 'salvage_rights') {
    return '<span class="port-positive">BERGUNGSRECHTE ERTEILT · WRACK KANN AUSGESCHLACHTET WERDEN</span>';
  }
  return '<span>EINSATZ ABGESCHLOSSEN</span>';
}

export function renderSectorEvent(model: SalvageSpaceViewModel, container: HTMLElement): void {
  const event = model.sectorEvent;
  const wreck = model.wrecks[0];
  const selectedDistress =
    event?.type === 'distress-rescue' && wreck?.id === model.selectedWreck?.id;
  container.hidden = !event || (event.type === 'distress-rescue' && !selectedDistress);
  if (!event || container.hidden) {
    container.replaceChildren();
    return;
  }
  if (event.type === 'relics') {
    container.innerHTML =
      '<strong>RELIKTJAGD · ' +
      decodedRecorders(model.wrecks) +
      '/3 FLUGSCHREIBER</strong><span></span>';
    container.querySelector('span')!.textContent = relicHint(model.wrecks);
    return;
  }
  if (model.rescue) {
    const { oxygen, status, progress, range, distance, recovered } = model.rescue;
    container.innerHTML =
      '<strong>RETTUNGSKAPSEL · ' +
      Math.ceil(oxygen) +
      ' s O₂</strong><span>' +
      status +
      '</span>' +
      (recovered
        ? ''
        : '<span>' +
          Math.round(distance) +
          ' m · Reichweite ' +
          Math.round(range) +
          ' m · ' +
          Math.floor(progress * 100) +
          ' %</span>');
    return;
  }
  if (event.type === 'special-wreck') {
    container.innerHTML =
      '<strong>SELTENES BERGUNGSSIGNAL</strong><span>Zielkomponente bergen. Restmaterial ist optional.</span>';
    return;
  }

  const damage =
    event.distressStage === 'approach'
      ? 'DIAGNOSE AUSSTEHEND'
      : (event.distressDamageName ?? 'UNBEKANNT');
  container.innerHTML =
    '<strong>HILFERUF // HAVARIST</strong><span>SCHADEN: ' +
    damage +
    '</span><div class="sector-salvage-actions">' +
    distressActions(model) +
    '</div>';
}

type Contact = SalvageSpaceViewModel['wrecks'][number];
export function drawMissionBeacons(
  c: CanvasRenderingContext2D,
  camera: PvPMapCamera,
  model: SalvageSpaceViewModel,
  width: number,
  height: number
) {
  const rescue = model.rescue;
  const marker = (wreck: Contact, label: string, color: string) => {
    const p = camera.worldToScreen(wreck.position, width, height);
    const x = Math.max(82, Math.min(width - 82, p.x));
    const y = Math.max(62, Math.min(height - 60, p.y));
    c.save();
    c.translate(x, y);
    c.strokeStyle = c.fillStyle = color;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 17, 0, Math.PI * 2);
    c.stroke();
    if (x === p.x && y === p.y) {
      if (rescue) {
        c.fillRect(-4, -9, 8, 18);
        c.fillRect(-9, -4, 18, 8);
      }
      if (rescue && rescue.progress > 0) {
        const ship = camera.worldToScreen(model.ship.position, width, height);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(ship.x - x, ship.y - y);
        c.stroke();
      }
    } else {
      c.save();
      c.rotate(Math.atan2(p.y - y, p.x - x));
      c.beginPath();
      c.moveTo(11, 0);
      c.lineTo(-7, -8);
      c.lineTo(-7, 8);
      c.fill();
      c.restore();
    }
    c.font = 'bold 12px monospace';
    c.textAlign = 'center';
    c.fillText(label, 0, -24);
    c.restore();
  };
  if (rescue) {
    const pod = model.wrecks.find((w) => w.id.startsWith('pod-'));
    if (pod && !rescue.recovered)
      marker(
        pod,
        'SOS · ' + Math.ceil(rescue.oxygen) + ' s',
        rescue.oxygen > 25 ? '#72ffd5' : '#ff8760'
      );
    return;
  }
  if (model.sectorEvent?.type !== 'relics') return;
  const archive = model.wrecks.find((w) => w.relicRole === 'vault');
  if (!archive || (archive.component && archive.component.status !== 'available')) return;
  for (const wreck of model.wrecks) {
    if (wreck.relicRole === 'recorder' && !wreck.inspected)
      marker(wreck, wreck.scanLevel === 'surveyed' ? 'FLUGSCHREIBER' : 'ECHO', '#66dfef');
  }
  if (decodedRecorders(model.wrecks) >= 2) marker(archive, 'ARCHIV', '#ffcd73');
}

export function relicHint(wrecks: readonly Contact[]): string {
  const count = decodedRecorders(wrecks);
  const target = wrecks.find((w) => w.relicRole === 'vault');
  if (!target) return 'Kein Archivsignal';
  if (target.component?.status === 'recovered') return 'Relikt im Frachtraum · Feld verlassen';
  if (target.component?.status === 'destroyed') return 'Relikt zerstört · Bergung gescheitert';
  if (!count) return 'Echo auswählen und per Nahbereichsscan auslesen';
  const action = target.inspected ? 'Modul bergen' : 'Sektion scannen';
  if (count === 1)
    return 'Gesucht · ' + target.name + ' · ' + action + ' oder zweites Echo zur Ortung auslesen';
  if (count === 2)
    return 'Archiv markiert · ' + action + ' oder drittes Echo für sichere Bergung auslesen';
  return 'Sicherungscode vollständig · ' + action + ' · 100 %';
}
