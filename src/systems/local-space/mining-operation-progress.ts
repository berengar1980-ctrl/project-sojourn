export function miningWorkCycleSeconds(baseSeconds: number, workTimeMultiplier = 1): number {
  return Math.max(0.05, baseSeconds * Math.max(0.05, workTimeMultiplier));
}

export function miningResourceYieldAmount(baseAmount: number, yieldMultiplier = 1): number {
  return Math.max(1, Math.round(baseAmount * Math.max(0, yieldMultiplier)));
}
