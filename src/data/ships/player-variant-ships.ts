import type { ShipDefinition, ShipHardpoints } from '../../core/ship-types';
import { CAREER_STARTER_SHIP_CLASS } from '../../core/career-cast';
import { STANDARD_HULL_DEFAULTS } from './ship-role-profiles';
import hardpoints1 from './patrol-60m-player-01.hardpoints.json';
import hardpoints2 from './patrol-60m-player-02.hardpoints.json';
import hardpointsPatrol03 from './patrol-60m-player-03.hardpoints.json';
import hardpoints3 from './miner-80m-player-01.hardpoints.json';
import hardpoints4 from './miner-80m-player-02.hardpoints.json';
import hardpointsMiner03 from './miner-80m-player-03.hardpoints.json';
import hardpoints5 from './salvage-100m-player-01.hardpoints.json';
import hardpoints6 from './salvage-100m-player-02.hardpoints.json';
import hardpointsSalvage03 from './salvage-100m-player-03.hardpoints.json';
import hardpoints7 from './freighter-120m-player-01.hardpoints.json';
import hardpoints8 from './freighter-120m-player-02.hardpoints.json';
import allrounderHardpoints from './allrounder-30m-light-01.hardpoints.json';

/** Player hull definitions use the same schema and class profiles as NPC hulls. */
export const playerVariantShips: readonly ShipDefinition[] = [
  {
    id: 'patrol-60m-player-01',
    name: '60 m Patrol Prototyp',
    role: 'patrol',
    nominalLengthMeters: 60,
    ...STANDARD_HULL_DEFAULTS.patrol,
    sprite: {
      assetUrl: new URL('../../../resources/ships/patrol/patrol-60m-player-01.png', import.meta.url)
        .href,
      widthPx: 260,
      heightPx: 180,
      facing: 'right',
      hardpoints: hardpoints1 as ShipHardpoints,
    },
  },
  {
    id: 'patrol-60m-player-02',
    name: '60 m Patrol Standard',
    role: 'patrol',
    nominalLengthMeters: 60,
    ...STANDARD_HULL_DEFAULTS.patrol,
    sprite: {
      assetUrl: new URL('../../../resources/ships/patrol/patrol-60m-player-02.png', import.meta.url)
        .href,
      widthPx: 260,
      heightPx: 159,
      facing: 'right',
      hardpoints: hardpoints2 as ShipHardpoints,
    },
  },
  {
    id: 'patrol-60m-player-03',
    name: '60 m Patrol Prototyp III',
    role: 'patrol',
    nominalLengthMeters: 60,
    ...STANDARD_HULL_DEFAULTS.patrol,
    sprite: {
      assetUrl: new URL('../../../resources/ships/patrol/patrol-60m-player-03.png', import.meta.url)
        .href,
      widthPx: 260,
      heightPx: 167,
      facing: 'right',
      hardpoints: hardpointsPatrol03 as ShipHardpoints,
    },
  },
  {
    id: 'miner-80m-player-01',
    name: '80 m Miner Prototyp',
    role: 'mining',
    nominalLengthMeters: 80,
    ...STANDARD_HULL_DEFAULTS.mining,
    sprite: {
      assetUrl: new URL('../../../resources/ships/mining/miner-80m-player-01.png', import.meta.url)
        .href,
      widthPx: 346,
      heightPx: 237,
      facing: 'right',
      hardpoints: hardpoints3 as ShipHardpoints,
    },
  },
  {
    id: 'miner-80m-player-02',
    name: '80 m Miner Standard',
    role: 'mining',
    nominalLengthMeters: 80,
    ...STANDARD_HULL_DEFAULTS.mining,
    sprite: {
      assetUrl: new URL('../../../resources/ships/mining/miner-80m-player-02.png', import.meta.url)
        .href,
      widthPx: 346,
      heightPx: 243,
      facing: 'right',
      hardpoints: hardpoints4 as ShipHardpoints,
    },
  },
  {
    id: 'miner-80m-player-03',
    name: '80 m Miner III',
    role: 'mining',
    nominalLengthMeters: 80,
    ...STANDARD_HULL_DEFAULTS.mining,
    sprite: {
      assetUrl: new URL('../../../resources/ships/mining/miner-80m-player-03.png', import.meta.url)
        .href,
      widthPx: 346,
      heightPx: 218,
      facing: 'right',
      hardpoints: hardpointsMiner03 as ShipHardpoints,
    },
  },
  {
    id: 'salvage-100m-player-01',
    name: '100 m Salvager Prototyp',
    role: 'salvage',
    nominalLengthMeters: 100,
    ...STANDARD_HULL_DEFAULTS.salvage,
    sprite: {
      assetUrl: new URL(
        '../../../resources/ships/salvage/salvage-100m-player-01.png',
        import.meta.url
      ).href,
      widthPx: 432,
      heightPx: 260,
      facing: 'right',
      hardpoints: hardpoints5 as ShipHardpoints,
    },
  },
  {
    id: 'salvage-100m-player-02',
    name: '100 m Salvager Standard',
    role: 'salvage',
    nominalLengthMeters: 100,
    ...STANDARD_HULL_DEFAULTS.salvage,
    sprite: {
      assetUrl: new URL(
        '../../../resources/ships/salvage/salvage-100m-player-02.png',
        import.meta.url
      ).href,
      widthPx: 432,
      heightPx: 285,
      facing: 'right',
      hardpoints: hardpoints6 as ShipHardpoints,
    },
  },
  {
    id: 'salvage-100m-player-03',
    name: '100 m Salvager III',
    role: 'salvage',
    nominalLengthMeters: 100,
    ...STANDARD_HULL_DEFAULTS.salvage,
    sprite: {
      assetUrl: new URL(
        '../../../resources/ships/salvage/salvage-100m-player-03.png',
        import.meta.url
      ).href,
      widthPx: 432,
      heightPx: 304,
      facing: 'right',
      hardpoints: hardpointsSalvage03 as ShipHardpoints,
    },
  },
  {
    id: 'freighter-120m-player-01',
    name: '120 m Freighter Prototyp',
    role: 'freighter',
    nominalLengthMeters: 120,
    ...STANDARD_HULL_DEFAULTS.freighter,
    sprite: {
      assetUrl: new URL(
        '../../../resources/ships/freighter/freighter-120m-player-01.png',
        import.meta.url
      ).href,
      widthPx: 518,
      heightPx: 284,
      facing: 'right',
      hardpoints: hardpoints7 as ShipHardpoints,
    },
  },
  {
    id: 'freighter-120m-player-02',
    name: '120 m Freighter Standard',
    role: 'freighter',
    nominalLengthMeters: 120,
    ...STANDARD_HULL_DEFAULTS.freighter,
    sprite: {
      assetUrl: new URL(
        '../../../resources/ships/freighter/freighter-120m-player-02.png',
        import.meta.url
      ).href,
      widthPx: 518,
      heightPx: 376,
      facing: 'right',
      hardpoints: hardpoints8 as ShipHardpoints,
    },
  },
  {
    id: 'allrounder-30m-light-01',
    name: CAREER_STARTER_SHIP_CLASS,
    role: 'allrounder',
    nominalLengthMeters: 30,
    ...STANDARD_HULL_DEFAULTS.allrounder,
    sprite: {
      assetUrl: new URL(
        '../../../resources/ships/allrounder/allrounder-30m-light-01.png',
        import.meta.url
      ).href,
      widthPx: 136,
      heightPx: 78,
      facing: 'right',
      hardpoints: allrounderHardpoints as ShipHardpoints,
    },
  },
];
