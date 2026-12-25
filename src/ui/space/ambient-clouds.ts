type Point = { readonly x: number; readonly y: number };
type Project = (point: Point) => Point;
let dustTexture: HTMLCanvasElement | undefined;

function random(seed: number): number {
  return ((Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0) / 4294967296);
}

function texture(): HTMLCanvasElement {
  if (dustTexture) return dustTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let i = 0; i < 80; i++) {
      const angle = random(i * 19 + 3) * Math.PI * 2;
      const distance = Math.sqrt(random(i * 31 + 8)) * 76;
      const x = 128 + Math.cos(angle) * distance;
      const y = 128 + Math.sin(angle) * distance * 0.65;
      const radius = 18 + random(i * 47 + 11) * 32;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, 'rgba(170,145,116,0.12)');
      gradient.addColorStop(0.45, 'rgba(145,125,105,0.06)');
      gradient.addColorStop(1, 'rgba(145,125,105,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }
  dustTexture = canvas;
  return canvas;
}

export function drawDustCloud(
  ctx: CanvasRenderingContext2D, point: Point, radius: number, angle: number, opacity: number
): void {
  if (radius < 1 || opacity <= 0) return;
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(angle);
  ctx.globalAlpha *= Math.min(1, opacity);
  ctx.drawImage(texture(), -radius, -radius * 0.65, radius * 2, radius * 1.3);
  ctx.restore();
}

export function drawFieldDust(
  ctx: CanvasRenderingContext2D, width: number, height: number,
  worldWidth: number, worldHeight: number, project: Project, scale: number,
  seed: number, time: number, density: number, foreground = false
): void {
  const count = Math.round(14 * density);
  for (let i = 0; i < count; i++) {
    const key = seed + i * 137;
    const x = random(key + 11) * worldWidth;
    const y = random(key + 27) * worldHeight;
    const point = project({
      x: x + Math.sin(time * 0.012 + i) * worldWidth * 0.015,
      y: y + Math.cos(time * 0.009 + i) * worldHeight * 0.015,
    });
    const radius = Math.min(worldWidth, worldHeight) * (0.055 + random(key + 43) * 0.07) * scale;
    if (point.x + radius < 0 || point.y + radius < 0 ||
        point.x - radius > width || point.y - radius > height) continue;
    drawDustCloud(ctx, point, radius, random(key + 71) * Math.PI + time * 0.003, foreground ? 0.48 : 0.7);
  }
}

/** Irregular, separated gas filaments with fading ends. */
export function drawAsteroidGas(
  ctx: CanvasRenderingContext2D, id: string, point: Point, radius: number,
  rotation: number, time: number
): void {
  let seed = 0;
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed, 31) + id.charCodeAt(i) | 0;
  if (random(seed) > 0.16 || radius < 5) return;
  const angle = rotation + random(seed + 13) * Math.PI * 2;
  ctx.save();
  ctx.translate(point.x + Math.cos(angle) * radius * 0.86, point.y + Math.sin(angle) * radius * 0.86);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const phase = ((time * (0.32 + i * 0.018) + random(seed + i * 37)) % 1 + 1) % 1;
    const start = radius * phase * 1.65;
    const length = radius * (0.25 + random(seed + i * 51) * 0.6);
    const bend = Math.sin(time * 0.8 + i * 2.3) * radius * 0.17 * phase;
    const spread = (i - 3) * radius * 0.035 * (1 + phase);
    const gradient = ctx.createLinearGradient(start, 0, start + length, 0);
    gradient.addColorStop(0, 'rgba(170,215,225,0)');
    gradient.addColorStop(0.35, 'rgba(170,215,225,0.25)');
    gradient.addColorStop(1, 'rgba(170,215,225,0)');
    ctx.globalAlpha = (1 - phase) * 0.85;
    ctx.strokeStyle = gradient;
    ctx.lineWidth = Math.max(0.6, radius * (0.025 + phase * 0.045));
    ctx.beginPath();
    ctx.moveTo(start, spread);
    ctx.bezierCurveTo(start + length * 0.3, spread + bend,
      start + length * 0.7, spread - bend, start + length, spread + bend * 0.5);
    ctx.stroke();
  }
  ctx.restore();
}
