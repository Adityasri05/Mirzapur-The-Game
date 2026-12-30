import { interactionGroups } from '@react-three/rapier';
import type { VehicleCategory } from '../types/game';

/**
 * Authoritative 16-bit Rapier collision group indices.
 * Group 0: World (static ground, buildings, walls, police roadblocks)
 * Group 1: Player on-foot capsule
 * Group 2: Vehicles (parked fleet, moving traffic, active driven vehicle, police pursuit units)
 * Group 3: NPCs (standing, walking, seated open-world characters — NEVER seated drivers inside vehicles)
 */
export const PHYS_GROUP_WORLD = 0;
export const PHYS_GROUP_PLAYER = 1;
export const PHYS_GROUP_VEHICLE = 2;
export const PHYS_GROUP_NPC = 3;

export const GROUPS_WORLD = interactionGroups(
  [PHYS_GROUP_WORLD],
  [PHYS_GROUP_WORLD, PHYS_GROUP_PLAYER, PHYS_GROUP_VEHICLE, PHYS_GROUP_NPC],
);

export const GROUPS_PLAYER = interactionGroups(
  [PHYS_GROUP_PLAYER],
  [PHYS_GROUP_WORLD, PHYS_GROUP_VEHICLE, PHYS_GROUP_NPC],
);

export const GROUPS_VEHICLE = interactionGroups(
  [PHYS_GROUP_VEHICLE],
  [PHYS_GROUP_WORLD, PHYS_GROUP_PLAYER, PHYS_GROUP_VEHICLE, PHYS_GROUP_NPC],
);

export const GROUPS_NPC = interactionGroups(
  [PHYS_GROUP_NPC],
  [PHYS_GROUP_WORLD, PHYS_GROUP_PLAYER, PHYS_GROUP_VEHICLE],
);

/** Disabled group mask (0) used when a pooled or driven slot is inactive/parked offstage */
export const GROUPS_DISABLED = 0;

export interface VehicleColliderBox {
  halfExtents: [number, number, number];
  offset: [number, number, number];
}

/**
 * Scaled compound/cuboid collider definitions relative to vehicle ground origin (y = 0).
 * Covers ALL 8 classes cleanly so players never walk/run through hoods, beds, cabins, or bikes.
 */
const VEHICLE_COMPOUND_COLLIDERS: Record<VehicleCategory, VehicleColliderBox[]> = {
  motorcycle: [
    { halfExtents: [0.4, 0.52, 1.02], offset: [0, 0.52, 0] },
  ],
  scooter: [
    { halfExtents: [0.36, 0.48, 0.9], offset: [0, 0.48, 0] },
  ],
  auto: [
    { halfExtents: [0.64, 0.84, 1.26], offset: [0, 0.84, 0.04] },
  ],
  sedan: [
    { halfExtents: [0.89, 0.42, 2.14], offset: [0, 0.46, 0] },
    { halfExtents: [0.76, 0.34, 1.04], offset: [0, 1.14, 0.14] },
  ],
  suv: [
    { halfExtents: [0.95, 0.5, 2.26], offset: [0, 0.56, 0] },
    { halfExtents: [0.84, 0.42, 1.48], offset: [0, 1.44, 0.38] },
  ],
  jeep: [
    { halfExtents: [0.86, 0.48, 2.02], offset: [0, 0.54, 0.02] },
    { halfExtents: [0.78, 0.42, 1.26], offset: [0, 1.4, 0.52] },
  ],
  pickup: [
    // Chassis + cargo bed
    { halfExtents: [0.92, 0.48, 2.42], offset: [0, 0.54, 0.04] },
    // Elevated forward cab roof
    { halfExtents: [0.82, 0.42, 0.78], offset: [0, 1.42, -0.58] },
  ],
  truck: [
    // Long steel chassis + cargo body
    { halfExtents: [1.18, 0.96, 3.62], offset: [0, 1.1, 0.06] },
    // Elevated forward lorry cab
    { halfExtents: [1.12, 0.76, 1.02], offset: [0, 2.12, -2.46] },
  ],
};

export function getVehicleCompoundColliders(category: VehicleCategory): VehicleColliderBox[] {
  return VEHICLE_COMPOUND_COLLIDERS[category] ?? VEHICLE_COMPOUND_COLLIDERS.sedan;
}

export type ContactReactionKind = 'none' | 'stumble' | 'knockdown';

export interface ContactReactionResult {
  kind: ContactReactionKind;
  severity: number; // 0..1
  pushSpeedMs: number;
  stumbleSec: number;
  knockdownSec: number;
  recoverSec: number;
}

/**
 * Computes proportional physical impact reaction without explosive launches or gore.
 * Scales smoothly with relative closing speed and hitter/target mass ratio.
 */
export function computeContactReaction(
  closingSpeedMs: number,
  hitterMassKg = 1200,
  targetMassKg = 72,
): ContactReactionResult {
  const speed = Math.max(0, closingSpeedMs);
  const massFactor = Math.min(
    1.65,
    Math.max(0.65, Math.pow(hitterMassKg / Math.max(25, targetMassKg), 0.22)),
  );
  const effectiveImpact = speed * massFactor;

  if (effectiveImpact < 2.3) {
    return {
      kind: 'none',
      severity: Math.min(0.22, (effectiveImpact / 2.3) * 0.22),
      pushSpeedMs: Math.min(1.4, effectiveImpact * 0.42),
      stumbleSec: 0,
      knockdownSec: 0,
      recoverSec: 0,
    };
  }

  if (effectiveImpact < 5.7) {
    const sev = Math.min(0.62, 0.25 + ((effectiveImpact - 2.3) / 3.4) * 0.37);
    return {
      kind: 'stumble',
      severity: sev,
      pushSpeedMs: Math.min(4.2, 1.55 + (effectiveImpact - 2.3) * 0.72),
      stumbleSec: 0.44,
      knockdownSec: 0,
      recoverSec: 0.18,
    };
  }

  const sev = Math.min(1.0, 0.65 + ((effectiveImpact - 5.7) / 8.0) * 0.35);
  return {
    kind: 'knockdown',
    severity: sev,
    pushSpeedMs: Math.min(7.2, 3.8 + (effectiveImpact - 5.7) * 0.42),
    stumbleSec: 0.13,
    knockdownSec: 0.95,
    recoverSec: 0.68,
  };
}
