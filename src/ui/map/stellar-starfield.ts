import type { SpaceBackgroundView } from '../space/space-background-renderer';
import { projectSpaceOffset } from '../space/space-view-projection';

interface StellarPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
}

/** Fixed seeded 3D sky, independent of the star-map's simulation and zoom. */
export class StellarStarfield {
  private readonly groups: StellarPoint[][] = [[], [], []];

  constructor(seed: number) {
    let state = seed >>> 0;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let index = 0; index < 2400; index += 1) {
      const longitude = random() * Math.PI * 2;
      const z = random() * 2 - 1;
      const planar = Math.sqrt(1 - z * z);
      const radius = 24000 + random() * 45000;
      this.groups[index % 3]!.push({
        x: Math.cos(longitude) * planar * radius,
        y: Math.sin(longitude) * planar * radius,
        z: z * radius,
        size: 0.65 + random() * 1.15,
      });
    }
  }

  draw(context: CanvasRenderingContext2D, view: SpaceBackgroundView): void {
    const orientation = view.orientation ?? { yaw: 0, tilt: 0 };
    const focal = Math.max(1, view.height * 0.82);
    const colors = ['rgba(181,205,230,.38)', 'rgba(217,230,245,.62)', 'rgba(248,233,208,.78)'];
    for (const [index, group] of this.groups.entries()) {
      context.fillStyle = colors[index]!;
      for (const star of group) {
        const point = projectSpaceOffset(
          star.x - view.cameraCenter.x * 0.45,
          star.y - view.cameraCenter.y * 0.45,
          star.z,
          orientation
        );
        const depth = -point.depth;
        if (depth <= 100) continue;
        const x = view.width / 2 + (point.x * focal) / depth;
        const y = view.height / 2 + (point.y * focal) / depth;
        if (x < -2 || y < -2 || x > view.width + 2 || y > view.height + 2) continue;
        const size = star.size * (index === 0 ? 0.8 : 1);
        context.fillRect(x, y, size, size);
      }
    }
  }
}
