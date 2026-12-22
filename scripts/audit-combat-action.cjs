'use strict';
// node scripts/audit-combat-action.cjs [seeds per tier] [limit in seconds] [stress]
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadStandaloneTypeScriptModule } = require('../tests/ts-module-loader.cjs');
const { createMotionMetrics } = require('./combat-motion-metrics.cjs');
const root = path.resolve(__dirname, '..');
const load = (name) => loadStandaloneTypeScriptModule(root, 'src/' + name + '.ts');
const { createDefaultDuelDrafts, duelCombatant } = load('ui/start/duel-combatant-setup');
const { crewDefinitions } = load('data/crew/crew-definitions');
const { getPlayerShipDefinition } = load('systems/ships/index');
const { MAX_COMPONENT_TIER, SHIP_UPGRADE_RULES, SHIP_UPGRADE_STAGES } = load(
  'data/ships/ship-upgrade-rules'
);
const { createStrategicCombatService } = load('systems/combat/strategic-combat-service');
const { COMBAT_STEP_SECONDS: dt } = load('core/simulation-step');
// Standard keeps all three guns powered. Stress mounts the full default
// battery with all components at the selected tier, including the reactor.
function loadouts(tier, stress = false) {
  const drafts = createDefaultDuelDrafts(crewDefinitions.map((c) => c.id));
  const stage = stress
    ? SHIP_UPGRADE_STAGES.find((s) => SHIP_UPGRADE_RULES[s].maxTier >= tier)
    : SHIP_UPGRADE_STAGES.at(-1);
  const upgrade = (id) => id.replace(/\d+$/, String(tier));
  return drafts.map((draft, i) => {
    draft.upgradeStage = stage;
    for (const key of [
      'reactorId',
      'engineId',
      'sensorId',
      'shieldId',
      'hullId',
      'armorId',
      'tractorId',
    ])
      draft[key] = upgrade(draft[key]);
    draft.weapons = draft.weapons.map(upgrade);
    draft.mines = draft.mines.slice(0, SHIP_UPGRADE_RULES[stage].mineSlots).map(upgrade);
    if (!stress) {
      draft.reactorId = 'reactor' + SHIP_UPGRADE_RULES[stage].maxTier;
      draft.weapons = draft.weapons.slice(0, 3);
      draft.tractorId = 'tractor1';
      draft.sensorId = 'sensor1';
      draft.shieldId = 'shield1';
    }
    const setup = duelCombatant(i, draft, getPlayerShipDefinition(draft.shipId));
    if (!stress) assert(setup.power.combat <= setup.power.output, 'overloaded tier ' + tier);
    assert.deepEqual(
      setup.weapons.map((w) => w.id),
      draft.weapons
    );
    assert.deepEqual([...new Set(setup.mines.map((m) => m.id))], draft.mines);
    return setup;
  });
}
function ramStamp(a, b) {
  return Math.max(a.ramImpactAt ?? -1, b.ramImpactAt ?? -1);
}
function passDrift(actors) {
  let drift = 0;
  for (const ship of actors) {
    const sideSpeed = Math.abs(
      ship.velocity.y * Math.cos(ship.headingRadians) -
        ship.velocity.x * Math.sin(ship.headingRadians)
    );
    if (ship.flightPass && sideSpeed > ship.setup.combatSpeed * 0.25) drift += dt;
  }
  return drift;
}
function measure(pair, seed, limit = 240) {
  const battle = createStrategicCombatService(...pair, seed);
  const motion = createMotionMetrics(pair.map((s) => s.combatSpeed));
  let frame = battle.getSnapshot();
  let last = 0,
    longest = 0,
    drift = 0,
    passes = 0,
    ramContacts = 0,
    ramRuns = 0,
    nearMisses = 0;
  let lastRam = -1;
  let closest = Infinity,
    engaged = false,
    previous = Infinity,
    closing = false,
    contact = false;
  const actors = ['attacker', 'defender'].map((side) => battle.getParallelActor(side));
  const hp = () => actors.reduce((sum, a) => sum + a.hullHp + a.shieldHp, 0);
  let health = hp();
  for (let tick = 0; tick < Math.floor(limit / dt) && !frame.winner; tick++) {
    frame = battle.tick(dt);
    motion.sample(frame);
    const now = frame.elapsedSeconds;
    longest = Math.max(longest, now - last);
    if (hp() < health) last = now;
    health = hp();
    const a = frame.attacker,
      b = frame.defender;
    const distance = Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
    const ram = Boolean(a.ramPhase || b.ramPhase);
    if (ram && !engaged) ramRuns++;
    engaged = ram;
    if (distance < previous) {
      if (!closing) {
        closest = Infinity;
        contact = false;
      }
      closing = true;
      closest = Math.min(closest, distance);
    }
    const stamp = ramStamp(a, b);
    if (stamp > lastRam) {
      lastRam = stamp;
      ramContacts++;
      contact = true;
    }
    if (
      frame.combatLog.some(
        (e) => e.timeSeconds === +now.toFixed(2) && e.detail.startsWith('Rumpfkontakt')
      )
    )
      contact = true;
    if (closing && distance > closest + 40) {
      if (!contact && closest < 400) passes++;
      if (!contact && closest < 100) nearMisses++;
      closing = false;
    }
    previous = distance;
    drift += passDrift(actors);
  }
  const metrics = motion.summarize();
  assert.equal(metrics.invalidFrames, 0);
  return {
    seed,
    seconds: +frame.elapsedSeconds.toFixed(2),
    result: frame.outcomeReason ?? 'timeout',
    gap: +longest.toFixed(2),
    passes,
    nearMisses,
    ramRuns,
    ramContacts,
    drift: +drift.toFixed(2),
    slow: metrics.longestBothSlowStreakSeconds,
  };
}
module.exports = { loadouts, measure };
if (require.main === module) {
  const rounds = Number(process.argv[2] ?? 3);
  const limit = Number(process.argv[3] ?? 240);
  assert(Number.isInteger(rounds) && rounds > 0 && Number.isFinite(limit) && limit >= dt);
  for (let tier = 1; tier <= MAX_COMPONENT_TIER; tier++) {
    const pair = loadouts(tier, process.argv[4] === 'stress');
    for (let i = 0; i < rounds; i++)
      console.log(
        JSON.stringify({
          tier,
          profile: process.argv[4] === 'stress' ? 'stress' : 'standard',
          power: pair.map((s) => s.power.combat - s.power.output),
          ...measure(pair, 1001 + i, limit),
        })
      );
  }
}
