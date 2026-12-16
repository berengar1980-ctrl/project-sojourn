import {
  completeCombatDiagnostics,
  previewOwners,
  type DiagnosticOwner,
} from '../../systems/combat/combat-ai-diagnostics';
import type { StrategicCombatService } from '../../systems/combat/strategic-combat-service-types';

/** Bounded sampled decision history, only recorded while the user enables the bridge. */
export function createCombatDiagnosticSession(
  owners: () => readonly DiagnosticOwner[],
  services: () => readonly StrategicCombatService[],
  elapsed: () => number,
  enabled: () => boolean
) {
  let last = -Infinity;
  let frames: { elapsedSeconds: number; firing: ReturnType<typeof previewOwners> }[] = [];
  return {
    sample() {
      if (!enabled()) {
        if (last !== -Infinity) {
          frames = [];
          last = -Infinity;
        }
        return;
      }
      const now = elapsed();
      if (now - last < 0.5) return;
      last = now;
      frames.push({ elapsedSeconds: now, firing: previewOwners(owners(), now) });
      if (frames.length > 240) frames.shift();
    },
    read(full: boolean) {
      const now = elapsed();
      return {
        elapsedSeconds: now,
        firing: previewOwners(owners(), now),
        ...(full
          ? {
              samples: frames,
              sampleIntervalSeconds: 0.5,
              services: completeCombatDiagnostics(services()),
            }
          : {}),
      };
    },
  };
}
