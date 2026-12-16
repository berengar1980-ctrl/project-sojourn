# Sojourn AI Bridge (local PvP tests)

This is a development interface for the ChatGPT desktop app's built-in browser
(WebMCP Site Tools), another local tool, or a future AI adapter. It requires the
already running game; no OpenAI API key or external server is required by Sojourn.
Availability of browser-provided Site Tools is controlled by ChatGPT.

## Start with ChatGPT desktop (WebMCP)

1. Start Sojourn with `start-sojourn.cmd` or `npm run dev`.
2. Open the **game itself** at `http://localhost:5173/` in ChatGPT's built-in
   browser (Windows: Ctrl+Shift+B). The health endpoint is only a connectivity
   test; it does not contain Site Tools. Disable the bridge in any other
   game tab first (only one tab can own the bridge).
3. Open PvP → Fleet PvP · AI Bridge. Click **AI Bridge aktivieren** in that same
   browser tab. Look for **WebMCP · 5 Site Tools bereit**.
4. In the browser's Site Tools menu (pointer icon), check the registered tools,
   then ask ChatGPT to read Sojourn's state. Grant website access if prompted.
5. Enable **Einstellungen / Testbefehle erlauben** only to permit changing the
   test setup or controlling the test battle. ChatGPT must still comply with
   browser permissions. No token needs to be pasted into ChatGPT.
6. Disable the bridge or exit the AI test tab to revoke registered tools and
   discard captured datasets. The original 1vs1 and FleetCombat · Test tabs
   remain unchanged.

The browser API is feature-detected. Tools are registered only while the bridge
is active. The five tools are `sojourn_read_state`, `sojourn_read_catalog`,
`sojourn_read_diagnostics`, `sojourn_configure_fleet`, and
`sojourn_control_battle`. They call the same dispatcher and permission check as
the HTTP bridge. Reads return detached JSON; each new read creates a capture.
Use its `captureId` and `path` (array of property names/indices) to read a
specific section consistently. For large sections use `nextOffset` as the
next `offset` to retrieve all JSON chunks. A new capture of the same kind
invalidates its predecessor. The page-local cached data is discarded on
revocation; data already returned to a conversation is not removed from it.
For a live state, omit `captureId`.

The browser must support the current WebMCP API, and site tools must be enabled
for the account/model. If the registration status says unavailable, use the
HTTP bridge with a separate local client as below. The built-in browser must
be tested on the actual user device before claiming end-to-end availability.

See [ChatGPT Site Tools](https://learn.chatgpt.com/docs/webmcp).

## Local HTTP client (alternative)

Open the AI test tab, enable the bridge and use the displayed token locally
as a Bearer authorization header. Never publish the token or store it in the
repository. Keep the game tab open; leaving the test screen, closing the tab,
or stopping Vite revokes access (a stale browser lease expires within 15 seconds).

Use the actual port printed by Vite. No Fritzbox port forwarding, external
tunnel, cloud access, arbitrary JavaScript evaluation or file-writing capability
is part of this interface. The server requires loopback remote address and
loopback Host, rejects external browser origins, requires explicit same-origin
game-tab activation, and distinguishes browser and controller credentials.
The local HTTP bridge is not enabled in the production static build; WebMCP
registration is tied to successful local HTTP bridge activation.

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

## Local Ollama agent (read-only observer)

The controller runs on the **gaming PC**, keeping the existing Sojourn
bridge bound to loopback. Only selected, compact game observations travel
to the Ollama PC on a trusted private network. Ollama never receives the
bridge token. No MCP, OpenAI API key, port forwarding or new dependencies.

1. Start Ollama on the second PC and install `qwen3:4b` and/or `qwen3:8b`.
2. Run Sojourn using the dev server; visit PvP → Fleet PvP · AI Bridge.
   Enable the bridge and leave **Einstellungen / Testbefehle erlauben** off.
   Start the chosen test fight in the game as usual.
3. On the gaming PC, open PowerShell in the Sojourn project folder and run:

   ```powershell
   npm run ai:observe -- --ollama http://192.168.178.51:11434 --model qwen3:4b
   ```

   Replace the IP with the actual address of the Ollama PC. Use the actual Vite
   port via `--bridge http://localhost:5173/__sojourn/ai` if it differs.
   Paste the displayed local bridge access token at the terminal prompt
   (visible only in that local terminal; do not share it). Alternatively set
   the local process environment variable `SOJOURN_AI_TOKEN`.

4. The terminal prints the model-selected queries, compact live observations,
   answer duration and German report. The next cycle starts after 10 seconds
   by default; change with `--interval 20`, or add `--once` for one cycle.
   Stop with Ctrl+C. Disabling the bridge or exiting the AI test tab invalidates
   access, and connection or validation errors stop the controller.

The model is never given a write tool. Its bounded JSON dialogue requests
`get_battle`, `get_ships`, `get_weapons` or `get_events` in batches; the
controller reads one fresh native snapshot per batch and projects only the
requested sections. Weapon and event lists are bounded and show omissions.
Reports are hypotheses, not automated changes. This is a privileged test
observer for balancing, not the information model for a competitive player.
The script does not use or alter existing tactics, navigation or saves.
An in-game monitor, active tactical commands, dual-model scheduling, and
persistent shared memory are deliberately not enabled yet.

## Autonomous fleet planning and experience (Ollama)

The first active AI task is the pre-battle purchase for **Team B only**.
Team A is hidden from the model. The same Fleet PvP AI Bridge tab, budget,
prices, hardpoint fitting, crew, energy and native combat profile are used.
The player remains in control of the map, budget, Team A and battle start.

Requirements: Node.js **22.13+ (24 recommended)** on the gaming PC for the
built-in SQLite module. The game and read-only observer retain their existing
Node requirements. Ollama runs on the other PC, with the local Qwen3 models.

1. Choose budget and map in Fleet PvP · AI Bridge. Reset weapon tuning
   experiments (planning is intentionally restricted to canonical values).
2. Activate the bridge and explicitly check **Einstellungen / Testbefehle erlauben**.
3. On the gaming PC in the project folder run:

   ```powershell
   npm run ai:plan -- --ollama http://192.168.178.51:11434 --model qwen3:8b
   ```

   Use the current real LAN IP and paste the local bridge access token.
   No API key, Python, database service or additional npm dependency is required.

4. The model queries hulls, crew, equipment and mount compatibility; it requests
   native loadout previews and selects validated previews with quantities to
   build a legal fleet. It has at most 24 model steps, eight candidate previews
   and six ships. The terminal prints decisions, preview costs, errors and the
   final fleet. Invalid budgets or incompatible components are rejected; there
   is no automatic fallback fleet. Overload is shown as a warning/risk using
   existing game semantics, not silently forbidden by a second rule.
5. The accepted fleet replaces only Team B; start the battle yourself.
   The controller waits for an actual tagged completed battle, then saves the result.
   Ctrl+C stops it; use `--plan-only` for planning without waiting or `--collect`
   to capture a still-accessible tagged fight afterward.

### Data and learning

Default database: `.sojourn-ai/experience.sqlite` (ignored by Git). Choose a
different local file using `--database <path>`. The controller saves its plan,
model, public match conditions, normalized loadout, cost, rationale, acceptance,
unique battle ID, seed, elapsed time, final actual actors and weapon telemetry,
per-duel outcomes and observed opposing roster **after completion**. The result
label is a conservative summary of native evidence (win/loss/inconclusive);
it does not replace the game engine's combat outcomes. Multiple polls of the
same battle cannot create multiple experiences. Incomplete fights do not
count as lessons. Editing the submitted Team B, budget or map before launch
invalidates its plan tag; unrelated fights do not teach that plan.

At the next planning session the model receives up to three prior completed
experiences matching map, similar budget (75–133%) and catalog fingerprint.
These include the past opponent roster and own weapons’ shots and damage totals.
This is retrieval-based learning, not weight training. The rationale is the
model's hypothesis; the recorded combat evidence is the source of truth.
The two models use the same local DB when pointed at the same path. This
version does not yet conduct automated multi-battle optimization or live
tactical intervention. Keep the planner running until the result has been
recorded; a closed game session cannot be reconstructed from a pending plan.

The planner's authenticated `POST /planning` is read-only. Queries include
`context`, `hulls`, `hull`, `crew`, `crew_detail`, `equipment`, and `preview`.
The actual `POST /command` action `submit-ai-fleet` is scoped to Team B and
requires the existing write permission; budget and map must still match.
Weapon data includes native damage, effective single-weapon cadence and
projectile/beam behavior. Movement preview runs the existing shared physics
primitives on detached ideal open-space poses, recording acceleration, braking,
stopping distance, 180-degree turning and coast distance. It is not a prediction
of an obstacle-filled live fight. Exact seeded map geometry and opposing roster
are not supplied before battle.

The original 1vs1 and FleetCombat test tabs and campaign saves do not use
this experience database. The database is exclusively external agent memory.
