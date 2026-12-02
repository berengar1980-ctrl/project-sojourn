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

The assigned civilian NPC is highlighted on the star map and intercepted
without starting combat. The encounter mounts the normal local-space scene,
panel, input handlers, player ship setup, map renderer and seeded exit gate.
An empty ordinary local field is used; there is no separate patrol canvas,
overlay or scene loop. The real NPC starts across the field and flies toward
the gate with the existing field-ship route/physics functions. The player
uses normal point navigation and selects the ship to use the standard
NAHBEREICHSSCAN button. Only continuous proximity counts toward the shared
five-second short-range clock; leaving range resets it. During scanning,
the ordinary point-route planner follows the moving target. Completion
checks actual NPC cargo and settles existing fines and inspection rewards.
The target can escape at the normal exit. The player leaves through the
same gate as in other local fields. The sector simulation continues.
Local encounter pose and partial scan are transient; saving in the local
scene is not supported. Common rank progression and hostile resistance
are not implemented here.
