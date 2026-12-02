# Career register UI

The active hull role selects exactly one seven-stage career preview. The
operations dialog is shared by the star-map toolbar and port navigation.
Existing freight, patrol, blockade and claim actions remain owned by their
original services. Dynamic signals and campaign journal use the event drawer.

Availability labels describe existing gameplay implementations, **not**
unlocked ranks. The optional careerLevel input defaults to rank 1 until the
canonical career progression owner supplies an authoritative rank. Future
stages remain expandable but cannot open their action tabs. The same
rank rule disables category tabs and rejects tab selection; ongoing
obligations remain accessible. The legacy patrol service rank is displayed
separately, not confused with the seven-stage career model.

This increment deliberately does not enforce rank rules in the existing
local field or economy domain actions: doing that before real advancement
exists could make existing gameplay permanently inaccessible. No persistent
progression state or new save schema is introduced.

Next: define a canonical career progress owner, event-based counters and
checkpoint integration; implement unlock rules in the existing action
owners and connect actual progress and contact notifications to this UI.

Map visibility now uses the shared core rank policy. Unaccepted freight and
salvage offers and other owners' claims are omitted until the corresponding
rank is available. Active assignments, accepted rescue events, owned claims,
ordinary mining and wreck sites, market events and visible NPC traffic remain.
Freight traps cannot be triggered before the signal rank. This is visibility
and entry gating, not a new progression owner.

## Starter inspection orders

The assigned civilian NPC is intercepted on the star map. The ordinary local
scene and controls are used, with the five native PvP field presets: empty,
sparse/dense asteroids and moderate/dense salvage. Salvage meshes and field
physics are shared with the existing salvage scene.
The player selects the real contact, orders a stop and scans only after it
has braked. The existing smuggling response policy may refuse the order.
A warning shot uses the native weapon launch, projectile and beam effects
with an intentional miss. If the warning is ignored the ordinary combat
engine may be engaged against that target. The legal mandate only exempts
this specific escalated target. No automatic following during scanning.
Ship traffic uses the shared live-field collision resolver.

A stop order has a provisional 1,800 m radio range and a shared radial visual pulse. Selecting a stopped target and starting the ordinary short-range scan requests one asynchronous approach route, then starts the five-second measurement on arrival. No repeated pursuit while scanning.

Physical ship-pair contacts use the common collision solver and forward the measured relative impact energy to the existing local shield service, including its impact visual and hull overflow. Worker planning is distinguished from active approach to prevent an early scan abort.
