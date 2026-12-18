import { drawCombatPlayerMarker } from '../combat/combat-ship-detail-renderer';
import { DEFAULT_COMBAT_DISPLAY, type FleetDisplayPreferences } from '../combat/fleet-display-menu';
import { drawContactInsignia, drawShipInsignia } from '../ships/pirate-insignia-renderer';
import { drawFieldNpcShipBase } from '../ships/field-npc-ship-renderer';
import { fieldShipInView } from '../ships/field-ship-sprite';
import { drawFieldNpcName, drawFieldNpcSelection } from '../ships/field-ship-annotations';
import { drawEmbeddedCombatShipTelemetry } from '../combat/embedded-combat-ship-telemetry';
import { isStationedDrone } from '../../systems/npcs/npc-combat-ai';
import type { PvPMapCamera } from '../combat/pvp-map-camera';
import { drawTargetDetailScanAtWorld } from '../local-operations/scan-effects';
import {
  drawFieldEscort,
  drawLocalSecurityDrone,
  localDroneShieldHits,
} from '../local-space/local-security-drone-visual';
import { drawLocalNpcCombatEffects } from '../local-space/local-space-npc-combat-effects';
import { drawDepotTransferEffect, drawSalvageWorkEffect } from './salvage-work-effect-renderer';
import { salvageWorkInRange } from '../../systems/salvage/salvage-work-navigation';
import type {
  SalvageNpcShipView,
  SalvageSpaceViewModel,
} from '../../features/salvage/salvage-space-view-model';
import { type ScreenPoint } from '../map/map-camera';
import { drawLocalSpaceExitGate } from '../map/local-space-exit-gate';
import { type ShieldImpactRenderer } from '../ships/shield-impact-renderer';
import { type ShipEngineEffectsRenderer } from '../ships/ship-engine-effects-renderer';
import type { ShipScreenGeometry } from '../ships/ship-hardpoint-projector';
import { type ShipLightingRenderer } from '../ships/ship-lighting-renderer';
export interface WreckHitArea {
  readonly id: string;
  readonly point: ScreenPoint;
  readonly radius: number;
}
export interface NpcHitArea {
  readonly id: string;
  readonly point: ScreenPoint;
  readonly radius: number;
}
export function fractional(value: number): number {
  return value - Math.floor(value);
}
export function hashId(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
export abstract class SalvageSceneLayers {
  protected combatDisplay: FleetDisplayPreferences = DEFAULT_COMBAT_DISPLAY;
  protected abstract model: SalvageSpaceViewModel;
  protected abstract camera: PvPMapCamera;
  protected abstract ensureNpcImage(url: string): HTMLImageElement;
  protected abstract engineEffects: ShipEngineEffectsRenderer;
  protected abstract context: CanvasRenderingContext2D;
  protected abstract shipLighting: ShipLightingRenderer;
  protected abstract shieldImpacts: ShieldImpactRenderer;
  protected abstract shipGeometry(width: number, height: number): ShipScreenGeometry;
  protected drawPlayerCombatAnnotations(geometry: ShipScreenGeometry): void {
    drawShipInsignia(this.context, this.model.ship.insignia, geometry);
    if (this.model.combat)
      drawEmbeddedCombatShipTelemetry(
        this.context,
        this.model.combat.attacker,
        geometry,
        this.combatDisplay
      );
    if (this.combatDisplay.playerMarker) drawCombatPlayerMarker(this.context, geometry);
  }
  protected drawExitGate(width: number, height: number): void {
    drawLocalSpaceExitGate(
      this.context,
      this.camera,
      width,
      height,
      this.model.width,
      this.model.height,
      this.model.backgroundSeed
    );
  }
  protected drawNpcSelection(point: ScreenPoint, geometry: ShipScreenGeometry): void {
    drawFieldNpcSelection(this.context, point, geometry);
  }
  protected drawNpcShips(
    width: number,
    height: number,
    timeSeconds: number,
    excludedIds: ReadonlySet<string> = new Set()
  ): NpcHitArea[] {
    const hits: NpcHitArea[] = [];
    for (const npc of this.model.npcShips) {
      if (excludedIds.has(npc.id) || !fieldShipInView(this.camera, npc, width, height)) continue;
      if (npc.id.startsWith('security-drone:')) {
        hits.push(
          drawFieldEscort(
            this.context,
            this.camera,
            npc,
            width,
            height,
            timeSeconds,
            this.model.npcCombats,
            isStationedDrone(npc.id) ? this.model.securityDrone : undefined
          )
        );
        continue;
      }
      const image = this.ensureNpcImage(npc.spriteUrl);
      const combatDefender =
        this.model.combat?.defender.id === npc.id
          ? this.model.combat.defender
          : (this.model.npcCombats
              ?.flatMap((duel) => [duel.attacker, duel.defender])
              .find((combatant) => combatant.id === npc.id) ?? null);
      const { point, geometry } = drawFieldNpcShipBase(
        this.context,
        this.camera,
        npc,
        image,
        combatDefender,
        width,
        height,
        timeSeconds,
        this.engineEffects,
        this.shipLighting,
        this.shieldImpacts,
        this.combatDisplay
      );
      hits.push({
        id: npc.id,
        point,
        radius: Math.max(18, Math.max(geometry.width, geometry.height) * 0.6),
      });
      drawContactInsignia(this.context, npc, geometry);
      if (npc.isSelected) this.drawNpcSelection(point, geometry);

      this.drawNpcWork(npc, point, geometry, width, height, timeSeconds);

      this.drawNpcName(npc.name, point, geometry);
    }
    drawLocalNpcCombatEffects(
      this.context,
      this.camera,
      this.model.npcCombats ?? [],
      width,
      height
    );
    this.drawStationedDrone(width, height, timeSeconds, excludedIds);
    return hits;
  }
  private drawNpcName(name: string, point: ScreenPoint, geometry: ShipScreenGeometry): void {
    drawFieldNpcName(
      this.context,
      name,
      point,
      geometry,
      this.combatDisplay.names,
      this.camera.getRelativeZoom()
    );
  }
  private drawStationedDrone(
    width: number,
    height: number,
    timeSeconds: number,
    excludedIds: ReadonlySet<string>
  ) {
    // In a player duel the native combat renderer owns the drone body.
    if (
      !isStationedDrone(this.model.combat?.defender.id) &&
      ![...excludedIds].some(isStationedDrone) &&
      !this.model.npcShips.some((npc) => isStationedDrone(npc.id))
    ) {
      drawLocalSecurityDrone(
        this.context,
        this.camera,
        this.model.securityDrone,
        width,
        height,
        timeSeconds,
        localDroneShieldHits(this.model.npcCombats)
      );
    }
  }
  private drawNpcWork(
    npc: SalvageNpcShipView,
    point: ScreenPoint,
    geometry: ShipScreenGeometry,
    width: number,
    height: number,
    timeSeconds: number
  ): void {
    if (this.model.combat?.defender.id === npc.id) return;
    const wreck = npc.targetWreckId
      ? this.model.wrecks.find((entry) => entry.id === npc.targetWreckId)
      : null;
    if (!wreck) return;
    if (npc.depotTransfer) {
      drawDepotTransferEffect(
        this.context,
        this.camera,
        this.model,
        npc.position,
        npc.depotTransfer,
        { width, height, timeSeconds }
      );
    } else if (npc.phase === 'scanning') {
      if (salvageWorkInRange(npc.position, wreck))
        this.drawNpcScan(
          point,
          wreck.position,
          wreck.radius,
          width,
          height,
          npc.scanProgress,
          timeSeconds
        );
    } else if (npc.salvageActive) {
      drawSalvageWorkEffect(
        this.context,
        this.camera,
        geometry,
        npc.hardpoints,
        wreck.position,
        false,
        0,
        width,
        height,
        timeSeconds
      );
    }
  }
  protected drawNpcScan(
    _shipPoint: ScreenPoint,
    targetWorld: { readonly x: number; readonly y: number },
    radius: number,
    width: number,
    height: number,
    progress: number,
    timeSeconds: number
  ): void {
    drawTargetDetailScanAtWorld(
      this.context,
      this.camera,
      targetWorld,
      radius,
      width,
      height,
      progress,
      timeSeconds
    );
  }
}
