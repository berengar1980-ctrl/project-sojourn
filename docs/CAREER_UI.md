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

The previous automatic in-flight dialogue is replaced by a single assigned
real NPC, requested at a civilian port. The target is highlighted on the
star map using its authorized tracking contact. The existing navigation
pursuit is used without initiating combat. At close range a neutral local
encounter reuses LocalSpaceService and LocalSpaceRenderer in an empty map.
A cooperative target holds station while sector simulation is suspended.
A continuous five-second proximity scan is required before settlement.
The inspection uses actual NPC cargo and existing fine/loss accounting.
Accepted target identity and inspection receipts use the patrol checkpoint.
Local encounter pose and partial scan are transient; reload resumes pursuit
and reopens the encounter. NPC resistance, flight and combat integration
remain follow-up work. Common career advancement remains incomplete.
