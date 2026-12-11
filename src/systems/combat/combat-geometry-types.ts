export interface CombatPoint {
  readonly x: number;
  readonly y: number;
}

export interface CombatShieldGeometry {
  readonly hull?: {
    readonly centerOffset: CombatPoint;
    readonly radiusX: number;
    readonly radiusY: number;
  };
  readonly centerOffset: CombatPoint;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly modifier: number;
}
