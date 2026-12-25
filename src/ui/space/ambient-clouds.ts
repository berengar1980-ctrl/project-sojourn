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
  seed: number, time: number, density: number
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
    drawDustCloud(ctx, point, radius, random(key + 71) * Math.PI + time * 0.003, 0.7);
  }
}

/** A thin translucent expanding gas fan, not a smoke-particle emitter. */
export function drawAsteroidGas(
  ctx: CanvasRenderingContext2D, id: string, point: Point, radius: number,
  rotation: number, time: number
): void {
  let seed = 0;
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed, 31) + id.charCodeAt(i) | 0;
  if (random(seed) > 0.16 || radius < 5) return;
  const angle = rotation + random(seed + 13) * Math.PI * 2;
  const pulse = 0.55 + 0.45 * Math.sin(time * 0.7 + seed);
  const length = radius * (1.4 + pulse);
  ctx.save();
  ctx.translate(point.x + Math.cos(angle) * radius * 0.86, point.y + Math.sin(angle) * radius * 0.86);
  ctx.rotate(angle);
  const gradient = ctx.createLinearGradient(0, 0, length, 0);
  gradient.addColorStop(0, 'rgba(195,232,239,0.42)');
  gradient.addColorStop(0.3, 'rgba(130,205,222,0.20)');
  gradient.addColorStop(1, 'rgba(130,205,222,0)');
  ctx.globalAlpha *= 0.45 + pulse * 0.55;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(0, -radius * 0.025);
  ctx.quadraticCurveTo(length * 0.5, -radius * 0.08, length, -radius * 0.24);
  ctx.lineTo(length, radius * 0.24);
  ctx.quadraticCurveTo(length * 0.5, radius * 0.08, 0, radius * 0.025);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
