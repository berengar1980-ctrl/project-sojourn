import { createPodRecoveryBattle } from './pod-recovery-fleet';
import { createPlayerCombatant } from './game-controller-combat';
import { liveFieldBystanders } from './game-controller-field-traffic';
import { createCombatant } from '../systems/combat/strategic-combat-geometry';
import { syncSalvageCombatField } from '../systems/combat/field-combat-arena';
import { hasClearTractorPath } from '../systems/combat/combat-tractor-pulse';
import { getShipDefinition } from '../systems/ships';
import type { SalvageSceneRuntime } from './game-controller-salvage-types';
import type { SalvageField } from '../core/salvage-types';
import type { StrategicCombatBystander } from '../systems/combat/strategic-combat-bystander-types';

const PICKUP_SECONDS = 4;
export class PodRecoveryScene {
  readonly fleet;
  readonly neutral;
  readonly range;
  private oxygen = 120;
  private held = 0;
  private distance = 0;
  private status = 'Kapsel anfliegen';
  private ended = false;
  constructor(field: SalvageField, options: SalvageSceneRuntime['options'], range: number) {
    this.fleet = createPodRecoveryBattle(field);
    this.neutral = createCombatant(
      createPlayerCombatant(options.ship, options.runtimeOptions ?? {}),
      'attacker',
      this.fleet.duels[0]!.getArena()
    );
    this.range = range;
  }
  get recovered() {
    return this.held >= PICKUP_SECONDS;
  }
  snapshot() {
    return {
      oxygen: this.oxygen,
      progress: this.held / PICKUP_SECONDS,
      range: this.range,
      distance: this.distance,
      status: this.status,
      recovered: this.recovered,
    };
  }
  presentation() {
    const state = this.fleet.getSnapshot();
    const duels = [...state.duels, ...state.supporters];
    const actors = new Map(duels.flatMap((d) => [d.attacker, d.defender]).map((a) => [a.id, a]));
    const ships = [...actors.values()].flatMap((a) => {
      const ship = getShipDefinition(a.shipId);
      if (!ship || a.hullHp <= 0 || state.escapedShipIds.includes(a.id)) return [];
      return [
        {
          ...a,
          speed: Math.hypot(a.velocity.x, a.velocity.y),
          phase: 'approaching' as const,
          targetWreckId: null,
          salvageActive: false,
          scanProgress: 0,
          nominalLengthMeters: ship.nominalLengthMeters,
          spriteUrl: ship.sprite.assetUrl,
          spriteAspectRatio: ship.sprite.widthPx / ship.sprite.heightPx,
          hardpoints: ship.sprite.hardpoints,
        },
      ];
    });
    return { duels, ships };
  }
  private contact(context: SalvageSceneRuntime): StrategicCombatBystander {
    const { service, field, options } = context;
    const ship = service.getShipState();
    const player = liveFieldBystanders(field).find((s) => s.id === 'player');
    return {
      ...player,
      id: 'player',
      shipId: options.ship.id,
      position: ship.position,
      headingRadians: ship.headingRadians,
      onWeaponHit: (hit) => {
        const { shield, hull } = service.getShipSystems();
        if (!shield || !hull || hull.currentHp <= 0) return;
        const target = this.neutral;
        target.position = { ...ship.position };
        target.headingRadians = ship.headingRadians;
        target.shieldHp = shield.currentHp;
        target.hullHp = hull.currentHp;
        target.shieldImpacts.length = 0;
        hit(target);
        service.receiveCrossfire(target);
      },
    };
  }
  tick(context: SalvageSceneRuntime, dt: number) {
    if (this.ended) return;
    const { field, service, options } = context;
    this.fleet.setBystanders([this.contact(context)]);
    this.fleet.advance(dt);
    const arena = this.fleet.duels[0]!.getArena();
    syncSalvageCombatField(field, { arena });
    if (service.getShipSystems().hull?.currentHp === 0) {
      this.ended = true;
      options.onPodExit?.(field.sourceLocationId, false);
      options.onReturnToStarMap();
      return;
    }
    if (this.recovered || this.oxygen <= 0) return;
    const pod = field.wrecks.find((w) => w.id === 'pod-' + field.sourceLocationId);
    const from = service.getShipState().position;
    this.distance = pod ? Math.hypot(from.x - pod.position.x, from.y - pod.position.y) : Infinity;
    const clear =
      pod &&
      this.range > 0 &&
      this.distance <= this.range &&
      hasClearTractorPath(from, pod.position, {
        ...arena,
        asteroids: arena.asteroids?.filter((a) => a.id !== pod.id) ?? [],
        obstacles: arena.obstacles?.filter((a) => a.id !== pod.id) ?? [],
      });
    this.advancePickup(dt, !!clear);
    if (this.recovered && pod) {
      this.fleet.removeFieldBody(pod.id);
      syncSalvageCombatField(field, { arena });
      options.log.write('RETTUNG > KAPSEL AN BORD · KARTENAUSGANG ANFLIEGEN');
    }
  }
  advancePickup(dt: number, clear: boolean) {
    if (this.recovered || this.oxygen <= 0) return;
    this.held = clear ? Math.min(PICKUP_SECONDS, this.held + Math.min(dt, this.oxygen)) : 0;
    this.oxygen = Math.max(0, this.oxygen - dt);
    if (this.recovered) this.status = 'Überlebende an Bord · Ausgang anfliegen';
    else if (!this.oxygen) this.status = 'Sauerstoff verbraucht · Einsatz gescheitert';
    else if (!this.range) this.status = 'Kein betriebsbereiter Traktor';
    else if (clear) this.status = 'Traktor aktiv · Position halten';
    else this.status = this.distance > this.range ? 'Kapsel anfliegen' : 'Sichtlinie blockiert';
  }
}
