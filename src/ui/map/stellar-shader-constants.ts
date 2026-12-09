/** Per-body constants previously recalculated in every fragment. */
export function stellarShaderConstants(
  yaw: number,
  tilt: number,
  time: number,
  seed: number,
  lightX: number,
  lightY: number
) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const surfaceAngle = time * 0.035 + seed * 6.283;
  const cloudAngle = time * 0.004;
  const hx = lightX + sy * st + 0.0001;
  const hy = lightY + cy * st + 0.0001;
  const hz = ct + 0.0001;
  const length = Math.hypot(hx, hy, hz) || 1;
  return {
    camera: [cy, sy, ct, st] as const,
    spin: [
      Math.cos(surfaceAngle),
      Math.sin(surfaceAngle),
      Math.cos(cloudAngle),
      Math.sin(cloudAngle),
    ] as const,
    halfVector: [hx / length, hy / length, hz / length] as const,
  };
}
