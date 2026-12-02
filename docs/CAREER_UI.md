# Career register UI

The active hull role selects exactly one seven-stage career preview. Existing
freight, patrol, blockade and claim actions remain owned by their original
services and are linked from the register. The event drawer remains the
entry point for dynamic signals and the campaign journal. The operations
dialog is shared by the star-map toolbar and port navigation.

Availability labels describe existing gameplay implementations, **not**
unlocked ranks. Except for the real patrol service rank, neither career
experience nor role rank is calculated by this UI. The proposed prerequisites
are explicitly previews. No persistent progression state, new save schema,
or gameplay restrictions are introduced by this change.

Next: define a canonical career progress owner, event-based counters and
checkpoint integration; implement unlock rules in the existing action
owners and connect actual progress and contact notifications to this UI.
