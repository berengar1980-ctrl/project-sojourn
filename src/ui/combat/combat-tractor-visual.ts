interface Point {
  readonly x: number;
  readonly y: number;
}

/** One thin, directional tractor link for impulse, lock, boost and towing. */
export function drawCombatTractorLink(
  context: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  elapsed: number,
  motion: 'pull' | 'push',
  opacity = 1
): void {
  if (opacity <= 0) return;
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (length < 1) return;
  const dx = (end.x - start.x) / length;
  const dy = (end.y - start.y) / length;
  const sign = motion === 'pull' ? -1 : 1;
  context.save();
  context.lineCap = 'round';
  context.globalAlpha = opacity;
  context.strokeStyle = 'rgba(80, 235, 208, 0.18)';
  context.lineWidth = 6;
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(end.x, end.y);
  context.stroke();
  context.strokeStyle = '#81e9d1';
  context.lineWidth = 1.2;
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(end.x, end.y);
  context.stroke();
  context.strokeStyle = '#c1ffed';
  context.lineWidth = 1.5;
  const spacing = 26;
  const offset = (((elapsed * 80 * sign) % spacing) + spacing) % spacing;
  for (let distance = offset + 5; distance < length - 5; distance += spacing) {
    const x = start.x + dx * distance;
    const y = start.y + dy * distance;
    context.beginPath();
    context.moveTo(x - dx * sign * 4 - dy * 3, y - dy * sign * 4 + dx * 3);
    context.lineTo(x, y);
    context.lineTo(x - dx * sign * 4 + dy * 3, y - dy * sign * 4 - dx * 3);
    context.stroke();
  }
  context.restore();
}
