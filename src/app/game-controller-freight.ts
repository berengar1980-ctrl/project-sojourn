import { shipRoleSupports } from '../core/ship-types';
import type { SectorNpcState } from '../core/npc-types';
import { careerTabUnlocked, freightOfferVisible } from '../core/career-access';
import { resolveShipRuntimeSetup } from '../systems/ships';
import {
  FreightContractService,
  freightServiceFor,
} from '../systems/operations/freight-contract-service';
import type { FreightCheckpoint } from '../systems/operations/freight-contract-checkpoint';
import type { PlayerTradeService } from '../systems/economy/player-trade-service';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export function freightFor(trade: PlayerTradeService): FreightContractService | undefined {
  return freightServiceFor(trade.player);
}

export function installFreight(context: ControllerRuntimeContext, saved?: FreightCheckpoint): void {
  if (context.finishFieldExercise) return;
  const { economy, reputation } = context;
  const civilianPorts = new Set(
    context.economy.scenario.world.locations
      .filter((location) => location.activities.dock && location.stationType !== 'pirate')
      .map((location) => location.id)
  );
  const pirateAvailable = (npc: SectorNpcState) =>
    Boolean(
      npc.pirate &&
      npc.hullHp > 0 &&
      !npc.travel &&
      !npc.combatMovement &&
      !(npc.combatRecoverySeconds ?? 0) &&
      npc.retiredUntilDay === undefined &&
      !economy.blockades.assigned(npc.id) &&
      !economy.protectsPirate(npc.factionId) &&
      !context.economy.scenario.world.locations.some(
        (location) =>
          location.id === npc.locationId &&
          (location.activities.mine || location.activities.salvage)
      )
    );
  const service = new FreightContractService(
    {
      world: economy.scenario.world,
      markets: economy.markets,
      trade: economy.trade,
      reputation,
      npcs: economy.sectorNpcs.npcs,
      civilianPorts,
      pirateAvailable,
      notice: (message) => context.systemLog.write(message),
    },
    saved
  );
  service.refresh(economy.situations.currentDay);
}

function freightIdle(context: ControllerRuntimeContext): string | null {
  const nav = context.navigation.getSnapshot();
  return shipRoleSupports(context.state.activeShip.role, 'freighter') &&
    !context.world.inForeignSystem() &&
    !nav.isTravelling &&
    !nav.isPursuing &&
    !context.engagements.activePlayerCombat()
    ? nav.currentLocationId
    : null;
}

function offerAccess(context: ControllerRuntimeContext) {
  return {
    shipRole: context.state.activeShip.role,
    careerLevel: context.state.missionTestLevel ?? 1,
  };
}
export function actFreight(context: ControllerRuntimeContext, action: string, id: string): boolean {
  const service = freightFor(context.economy.trade);
  const location = freightIdle(context);
  if (!service || !location) return false;
  if (action === 'freight-deliver' || action === 'freight-return') {
    if (context.state.mode !== 'port') return false;
    return action === 'freight-return'
      ? service.returnFreight(location)
      : service.deliver(location, context.economy.situations.currentDay);
  }
  const access = offerAccess(context);
  if (action === 'freight-intel')
    return (
      context.state.mode === 'port' && careerTabUnlocked(access, 'intel') && service.buyIntel()
    );
  return handleOffer(context, service, location, action, id);
}
function handleOffer(
  context: ControllerRuntimeContext,
  service: FreightContractService,
  location: string,
  action: string,
  id: string
) {
  const access = offerAccess(context);
  const mandate = action === 'freight-house';
  if (mandate && !careerTabUnlocked(access, 'house')) return false;
  const offer = service.offer(id);
  if (
    !offer ||
    !freightOfferVisible(
      offerAccess(context),
      offer.kind !== 'contract' || offer.deadline !== undefined
    )
  )
    return false;
  if (action === 'freight-route') {
    if (offer.kind !== 'contract') service.track(id);
    context.navigation.selectDestination(offer.sourceId);
    return true;
  }
  if (
    (!mandate && action !== 'freight-accept') ||
    offer.sourceId !== location ||
    (mandate && offer.kind !== 'contract')
  )
    return false;
  if (offer.kind === 'trap') return triggerFreightAmbush(context, id, location);
  if (offer.kind === 'contract' && context.state.mode !== 'port') return false;
  if (offer.kind === 'distress' && !['port', 'star-map'].includes(context.state.mode)) return false;
  const ship = context.state.activeShip;
  const runtime = resolveShipRuntimeSetup(ship, {
    ...context.crew.runtimeOptions(ship),
    installed: context.loadouts.get(ship),
  });
  const accepted = service.accept(id, location, runtime.cargoCapacityTons, mandate);
  if (accepted) context.navigation.selectDestination(offer.targetId);
  return accepted;
}

function triggerFreightAmbush(context: ControllerRuntimeContext, id: string, location: string) {
  if (context.state.mode !== 'star-map') return false;
  return (
    freightFor(context.economy.trade)?.resolveAmbush(
      id,
      location,
      (ids) => context.engagements.engagePirateAmbush?.(ids, location) ?? false
    ) ?? false
  );
}

export function observeFreight(context: ControllerRuntimeContext): void {
  if (context.finishFieldExercise) return;
  const service = freightFor(context.economy.trade);
  if (!service) return;
  service.refresh(context.economy.situations.currentDay);
  const location = freightIdle(context);
  if (!location || context.state.mode !== 'star-map') return;
  const tracked = service.trackedSignalId();
  const offer =
    tracked && service.offer(tracked)?.sourceId === location
      ? service.offer(tracked)
      : context.state.previousLocationId !== location
        ? service.trapAt(location)
        : null;
  if (offer?.kind === 'trap' && freightOfferVisible(offerAccess(context), true))
    triggerFreightAmbush(context, offer.id, location);
}
