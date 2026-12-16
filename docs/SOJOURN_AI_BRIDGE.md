# Sojourn AI Bridge (local PvP tests)

This is a development interface for a Windows desktop ChatGPT local session,
another local tool, or a future AI adapter. It requires the already running
game; no OpenAI API key or external server is required by Sojourn. Whether the
normal ChatGPT desktop app can make HTTP calls to this computer depends on its
local execution capability and permissions. The game cannot grant that
permission to ChatGPT.

## Start

1. Start Sojourn with `start-sojourn.cmd` or `npm run dev`.
2. Open the game at its local Vite URL (normally `http://localhost:5173`).
3. Open PvP → Fleet PvP · AI Bridge. Click **AI Bridge aktivieren**. A short-lived token is
   displayed. Enable **Einstellungen / Testbefehle erlauben** only to allow
   changes. The original 1vs1 and FleetCombat · Test tabs remain unchanged;
   the new mode can also run a one-ship-per-team test.
4. Keep the game tab open. In a ChatGPT desktop chat that has local execution,
   first ask it to GET `http://localhost:5173/__sojourn/ai/health`.
5. Use the displayed token locally as a Bearer authorization header for the
   other routes. Never publish the token or store it in the repository. Disconnect
   using the game's button. Leaving the test screen, closing the tab, or stopping
   the Vite server expires access (a stale browser lease expires within 15 seconds).

Use the actual port printed by Vite. No Fritzbox port forwarding, external
tunnel, cloud access, arbitrary JavaScript evaluation or file-writing capability
is part of this interface. The server requires loopback remote address and
loopback Host, rejects external browser origins, requires explicit same-origin
game-tab activation, and distinguishes browser and controller credentials.
It is not enabled in the production static build.

For example, PowerShell on the same PC (enter the token locally):

```powershell
$base = "http://localhost:5173/__sojourn/ai"
Invoke-RestMethod "$base/health"
$h = @{ Authorization = "Bearer " + $env:SOJOURN_AI_TOKEN }
Invoke-RestMethod "$base/state" -Headers $h
Invoke-RestMethod "$base/diagnostics" -Headers $h |
  ConvertTo-Json -Depth 100 | Set-Content sojourn-diagnostics.json
```

Set `SOJOURN_AI_TOKEN` to the current token in the local process before running
authorized commands. A 401/403 response means access has not been granted;
a 409 means another request is in flight; a 504 means the game tab did not
answer. A game-side validation rejection returns 422 with an error message.

## API

| Method | Route suffix | Purpose                                                                                                                                                         |
| ------ | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | /health      | Public loopback-only availability and connection indicator                                                                                                      |
| GET    | /catalog     | Canonical hulls, weapons, modules, prices, crew and map IDs                                                                                                     |
| GET    | /state       | Lobby configuration or current battle, team/ship data, actual weapon telemetry, native scheduler preview                                                        |
| GET    | /diagnostics | Full native combat snapshots, checkpoints, logs, per-service analysis, firing samples and browser errors; performance report when game is opened with `?perf=1` |
| POST   | /command     | Explicitly authorized Fleet PvP settings and test controls                                                                                                      |

The current firing preview uses the same range, cooldown/lookahead, arc,
obstacle, subsystem and energy predicates as the native engine, followed by
its real volley selector. A preview is an observation at the captured game
time, **not** a command or a guarantee of a future shot. Launch counts, hits,
damage, cooldown and last-fired time are the actual existing telemetry.
Samples are taken every 0.5 simulation seconds while enabled, retaining up to
240 samples (approximately two minutes); the underlying service log and native
checkpoint are exported separately. The bridge keeps the last finished or
returned Fleet PvP battle for later diagnosis until the next test or lobby
exit. Full snapshots intentionally reveal both teams for test balancing, not
fair competitive multiplayer.

### Configure / experiments

First GET /state, modify the returned `setup` object, then POST:

```json
{
  "action": "configure",
  "setup": {
    "budget": 20000000,
    "map": "empty",
    "teams": [
      [
        {
          "shipId": "patrol-60m-player-01",
          "crewId": "<catalog crew ID>",
          "weapons": ["weapon-railgun-1"],
          "mines": [],
          "reactorId": "reactor4"
        }
      ],
      [
        {
          "shipId": "patrol-60m-player-01",
          "crewId": "<catalog crew ID>",
          "weapons": ["weapon-railgun-1"],
          "mines": [],
          "reactorId": "reactor4"
        }
      ]
    ],
    "seed": 12345,
    "weaponTuning": [
      {
        "weaponId": "weapon-railgun-1",
        "shieldDamageMultiplier": 1.0,
        "hullDamageMultiplier": 1.1,
        "rangeMultiplier": 1.0,
        "cooldownMultiplier": 0.95
      }
    ]
  }
}
```

Use real IDs from /catalog, preserve the weapon slot order, and leave unarmed
slots empty. Team budgets, equipment compatibility, crew IDs and 1–6 ships per
team are validated before the change is applied. Configurations are replaced
atomically. Fixed seed allows repeatable comparison; null selects a random seed.
All multipliers default to 1 and are restricted to 0.1–3. Copies are applied
before a battle, symmetrically to the named weapon IDs on both teams. The normal
catalog, prices, and career ownership are untouched. Reset experiment in the
lobby or configure an empty weaponTuning array. No tactical commands or automatic
permanent balancing writes are implemented here.

Other commands use a simple JSON body:

```json
{ "action": "start" }
```

`pause`, `resume`, and `return-to-lobby` are also supported while in battle.
Settings may be changed only in the lobby. The separate permission checkbox
blocks all commands when unchecked. To reproduce an experiment, use the same
config, map and seed; inspect the actual battle seed in /state.
