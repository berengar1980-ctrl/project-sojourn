interface TractorPayload {
  readonly kind: string;
  readonly radius: number;
  readonly throwProtected?: boolean;
  readonly routeBlocking?: boolean;
  readonly containerVariant?: string;
  readonly sectionVariant?: string;
  readonly combatWreckVariant?: string;
  readonly destroyedShipId?: string;
}

/** The one eligibility rule for expendable field debris, never loot or structural bodies. */
export function isExpendableTractorPayload(candidate: TractorPayload): boolean {
  return (
    candidate.kind === 'debris' &&
    !candidate.throwProtected &&
    !candidate.routeBlocking &&
    !candidate.containerVariant &&
    !candidate.sectionVariant &&
    !candidate.combatWreckVariant &&
    !candidate.destroyedShipId &&
    candidate.radius >= 5 &&
    candidate.radius <= 35
  );
}
