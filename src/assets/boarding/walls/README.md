# Boarding wall kit

The shared 3D renderer builds modules directly from reusable geometry. Center spacing is 2.0 units.
Wall height is 2.85 units, doorway clear width is 1.24 units, and the header underside is at 2.2 units.
The door threshold is 0.03 units high. Each side has two telescoping sections, fully contained in the
wall cell when open. Red and yellow pipe centerlines remain at 1.33 and 1.10 units at every connection.

The old optional 2.65-unit GLB kit is not loaded by this revision, because its narrow doorway
and two-leaf animation do not match these dimensions. No local asset installation is required.

## Module variants

All variants reuse the same panel geometry and materials. The `wallVisuals` map property accepts
per-hex overrides, for example:

```ts
wallVisuals: {
  '2,2': { kind: 'terminal', inlet: 'left', turn: 0 },
  '3,2': { pipes: false },
  '4,2': { kind: 'corner_90', rotationDegrees: 0, pipes: false },
}
```

- `straight`, `corner_60`, `corner_90`, `corner_120`, and `door` accept `pipes: false`.
- `terminal` has a single inlet on the left or right; both pipes turn down to the deck.
- `corner_90` is an explicit module. Its perpendicular arm is 0.9 units long to remain inside
  the existing hex footprint. Normal automatic corners retain their 60/120-degree angles so
  adjacent hex-center connectors remain aligned. Use explicit art direction for 90-degree corners.
- Door variants use the same four telescoping leaves and opening geometry.
- `turn` rotates by 60 degrees; `rotationDegrees` overrides it for custom placement.

The 13 existing maps retain their current layouts; these options are ready for the map redesign.
