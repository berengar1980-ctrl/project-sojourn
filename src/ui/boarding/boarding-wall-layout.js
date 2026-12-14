// Direction indices rotate clockwise in XZ, matching boarding-scene's axial grid.
export function wallLayout(hex, solid, directions, door = false) {
  const links = directions.flatMap(([dq, dr], i) =>
    solid.has(hex.q + dq + ',' + (hex.r + dr)) ? [i] : []
  );
  for (let i = 0; i < 3; i += 1) {
    if (links.includes(i) && links.includes(i + 3)) {
      if (door || links.length === 2) return { kind: door ? 'door' : 'straight', turn: i };
    }
  }
  if (door) return { kind: 'door', turn: (links[0] ?? 0) % 3 };
  if (links.length < 2) return { kind: 'straight', turn: (links[0] ?? 0) % 3 };
  if (links.length === 2) {
    for (const [kind, offset] of [
      ['corner_120', 2],
      ['corner_60', 1],
    ]) {
      for (let i = 0; i < 6; i += 1) {
        if (links.includes((3 + i) % 6) && links.includes((3 + offset + i) % 6)) {
          return { kind, turn: i };
        }
      }
    }
  }
  return { kind: 'junction', turn: 0, links };
}

// Explicit art direction is independent of the authoritative wall/door collision map.
export function wallVisualLayout(map, hex, solid, directions, door = false) {
  const layout = wallLayout(hex, solid, directions, door);
  const override = map.wallVisuals?.[hex.q + ',' + hex.r];
  if (!override) return layout;
  const merged = { ...layout, ...override };
  if (door) merged.kind = 'door';
  else if (merged.kind === 'door') merged.kind = layout.kind;
  return merged;
}
