'use strict';

const { mkdirSync } = require('node:fs');
const { dirname, resolve } = require('node:path');
const { createHash } = require('node:crypto');

const DEFAULT_DB = '.sojourn-ai/experience.sqlite';
const catalogKey = (context, catalog) =>
  createHash('sha256')
    .update(JSON.stringify({ version: context.version, catalog }))
    .digest('hex');

function connectSqlite(file) {
  let sqlite;
  try {
    sqlite = require('node:sqlite');
  } catch {
    throw new Error('AI planning requires Node.js 22.13+ (Node 24 recommended) for local SQLite.');
  }
  if (file !== ':memory:') mkdirSync(dirname(resolve(file)), { recursive: true });
  return new sqlite.DatabaseSync(file);
}

function summarizeExperience(result) {
  const weaponTotals = new Map();
  const ownIds = new Set(
    (result.roster ?? []).filter((ship) => ship.team === 'b').map((ship) => ship.id)
  );
  for (const actor of result.finalActors ?? []) {
    if (!ownIds.has(actor.id)) continue;
    for (const weapon of actor.weapons ?? []) {
      const current = weaponTotals.get(weapon.weaponId) ?? {
        id: weapon.weaponId,
        shots: 0,
        shieldDamage: 0,
        hullDamage: 0,
      };
      current.shots += weapon.shotsFired;
      current.shieldDamage += weapon.shieldDamageDealt;
      current.hullDamage += weapon.hullDamageDealt;
      weaponTotals.set(weapon.weaponId, current);
    }
  }
  return {
    pastOpponent: (result.roster ?? [])
      .filter((ship) => ship.team === 'a')
      .map(({ shipId, weapons }) => ({ shipId, weapons })),
    ownWeaponPerformance: [...weaponTotals.values()],
  };
}

function planningErrorStore(db) {
  const recordError = db.prepare(`INSERT INTO planning_errors
    (model,catalog_key,message,last_seen) VALUES (?,?,?,?)
    ON CONFLICT(model,catalog_key,message) DO UPDATE SET
      last_seen=excluded.last_seen, occurrences=occurrences+1`);
  const recallErrors = db.prepare(`SELECT message,occurrences FROM planning_errors
    WHERE model=? AND catalog_key=? ORDER BY last_seen DESC LIMIT 3`);
  return {
    recordPlanningError(model, key, message) {
      recordError.run(model, key, message.slice(0, 250), new Date().toISOString());
    },
    recallPlanningErrors(model, key) {
      return recallErrors.all(model, key);
    },
  };
}

function initializeSchema(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, model TEXT NOT NULL,
      map TEXT NOT NULL, budget INTEGER NOT NULL, catalog_key TEXT NOT NULL,
      cost INTEGER NOT NULL, fleet TEXT NOT NULL, rationale TEXT NOT NULL,
      accepted INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS battles (
      id TEXT PRIMARY KEY, plan_id TEXT NOT NULL REFERENCES plans(id),
      created_at TEXT NOT NULL, seed INTEGER, elapsed REAL NOT NULL,
      outcome TEXT NOT NULL, result TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS planning_errors (
      model TEXT NOT NULL, catalog_key TEXT NOT NULL, message TEXT NOT NULL,
      last_seen TEXT NOT NULL, occurrences INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY(model,catalog_key,message)
    );
    CREATE INDEX IF NOT EXISTS plans_context ON plans(map, catalog_key, budget);
    CREATE INDEX IF NOT EXISTS battles_plan ON battles(plan_id);
  `);
}

/** SQLite is local agent experience, not a second career-save authority. */
function openExperienceDb(file = DEFAULT_DB) {
  const db = connectSqlite(file);
  initializeSchema(db);
  const insertPlan = db.prepare(`INSERT INTO plans
    (id,created_at,model,map,budget,catalog_key,cost,fleet,rationale)
    VALUES (?,?,?,?,?,?,?,?,?)`);
  const acceptPlan = db.prepare('UPDATE plans SET accepted = 1 WHERE id = ?');
  const getPlan = db.prepare('SELECT * FROM plans WHERE id = ?');
  const insertBattle = db.prepare(`INSERT OR IGNORE INTO battles
    (id,plan_id,created_at,seed,elapsed,outcome,result)
    VALUES (?,?,?,?,?,?,?)`);
  const recent = db.prepare(`SELECT p.model,p.budget,p.cost,p.fleet,b.result,b.outcome,b.elapsed
    FROM battles b JOIN plans p ON p.id = b.plan_id
    WHERE p.accepted = 1 AND p.map = ? AND p.catalog_key = ?
      AND p.budget BETWEEN ? AND ?
    ORDER BY b.created_at DESC LIMIT 3`);
  return {
    ...planningErrorStore(db),
    stage(plan) {
      insertPlan.run(
        plan.id,
        new Date().toISOString(),
        plan.model,
        plan.map,
        plan.budget,
        plan.catalogKey,
        plan.cost,
        JSON.stringify(plan.fleet),
        plan.rationale
      );
    },
    accept(id) {
      acceptPlan.run(id);
    },
    lookup(id) {
      const row = getPlan.get(id);
      return row ? { ...row, fleet: JSON.parse(row.fleet) } : null;
    },
    record(result) {
      const plan = getPlan.get(result.planId);
      if (!plan?.accepted) throw new Error('Unknown or unaccepted AI plan');
      if (plan.map !== result.map || plan.budget !== result.budget)
        throw new Error('Battle context does not match the stored plan');
      return Boolean(
        insertBattle.run(
          result.battleId,
          result.planId,
          new Date().toISOString(),
          result.seed ?? null,
          result.elapsed,
          result.outcome,
          JSON.stringify(result)
        ).changes
      );
    },
    recall(context, key) {
      return recent
        .all(
          context.map.id,
          key,
          Math.floor(context.budget * 0.75),
          Math.ceil(context.budget * 1.33)
        )
        .map((row) => {
          const result = JSON.parse(row.result);
          return {
            model: row.model,
            budget: row.budget,
            cost: row.cost,
            fleet: JSON.parse(row.fleet),
            outcome: row.outcome,
            elapsed: row.elapsed,
            finalTeamCounts: result.finalTeamCounts,
            outcomeEvidence: result.outcomeEvidence,
            ...summarizeExperience(result),
          };
        });
    },
    close() {
      db.close();
    },
  };
}

module.exports = { openExperienceDb, catalogKey, DEFAULT_DB };
