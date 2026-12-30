import type { VehicleCategory } from '../types/game';

/**
 * Unified animation mode enum covering on-foot locomotion, jump sub-states,
 * seat transitions, contact knockdowns/recovery, combat/reactions, and per-vehicle-class driving poses.
 * Forward in CharacterMesh is local -Z; positive X-rotation swings downward limbs forward (-Z),
 * negative knee/elbow X-rotation folds lower limb upward/forward.
 */
export type CharacterAnimMode =
  | 'swim' | 'tread'
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'jump_takeoff'
  | 'jump_airborne'
  | 'jump_land'
  | 'sit'
  | 'sit_down'
  | 'stand_up'
  | 'work'
  | 'talk'
  | 'alert'
  | 'search'
  | 'flee'
  | 'combat'
  | 'cover'
  | 'surrender'
  | 'arrest'
  | 'attack'
  | 'block'
  | 'dodge'
  | 'hit_react'
  | 'knockdown'
  | 'recover'
  | 'mount'
  | 'dismount'
  | 'ride'
  | 'ride_bike'
  | 'ride_scooter'
  | 'drive_auto'
  | 'drive_car'
  | 'drive_truck';

export const ALL_CHARACTER_ANIM_MODES: CharacterAnimMode[] = [
  'idle',
  'walk',
  'run',
  'sprint',
  'jump',
  'jump_takeoff',
  'jump_airborne',
  'jump_land',
  'sit',
  'sit_down',
  'stand_up',
  'work',
  'talk',
  'alert',
  'search',
  'flee',
  'combat',
  'cover',
  'surrender',
  'arrest',
  'attack',
  'block',
  'dodge',
  'hit_react',
  'knockdown',
  'recover',
  'mount',
  'dismount',
  'ride',
  'ride_bike',
  'ride_scooter',
  'drive_auto',
  'drive_car',
  'drive_truck',
];

export type VehicleDriverPoseMode =
  | 'ride_bike'
  | 'ride_scooter'
  | 'drive_auto'
  | 'drive_car'
  | 'drive_truck';

/**
 * Pure joint target pose written into a reusable object (zero GC allocations per frame).
 * Body hip origin in CharacterMesh is y = 0.88 when standing straight.
 * Notice Euler XYZ on limb hanging along -Y:
 * - Positive rotX swings limb FORWARD (-Z). Negative rotX swings limb BACKWARD (+Z).
 * - Positive rotZ swings limb toward +X (outward on RIGHT limb, inward on LEFT limb).
 * - Positive forearmX folds forearm UP/FORWARD (-Z -> +Y). Negative shinX folds shin BACKWARD (+Z).
 */
export interface CharacterTargetPose {
  bodyY: number;
  bodyRotX: number;
  bodyRotZ: number;
  torsoRotX: number;
  torsoRotY: number;
  torsoRotZ: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  lArmX: number;
  lArmZ: number;
  rArmX: number;
  rArmZ: number;
  lForearmX: number;
  rForearmX: number;
  lLegX: number;
  lLegZ: number;
  rLegX: number;
  rLegZ: number;
  lShinX: number;
  rShinX: number;
  /** Higher values snap faster (e.g. attack/hit_react); lower values blend smoothly. */
  blendRate: number;
}

export function createPoseBuffer(): CharacterTargetPose {
  return {
    bodyY: 0,
    bodyRotX: 0,
    bodyRotZ: 0,
    torsoRotX: 0,
    torsoRotY: 0,
    torsoRotZ: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    lArmX: 0,
    lArmZ: -0.08,
    rArmX: 0,
    rArmZ: 0.08,
    lForearmX: 0.14,
    rForearmX: 0.14,
    lLegX: 0,
    lLegZ: 0,
    rLegX: 0,
    rLegZ: 0,
    lShinX: 0,
    rShinX: 0,
    blendRate: 10,
  };
}

export function mapVehicleCategoryToDriverMode(category: VehicleCategory): VehicleDriverPoseMode {
  switch (category) {
    case 'motorcycle':
      return 'ride_bike';
    case 'scooter':
      return 'ride_scooter';
    case 'auto':
      return 'drive_auto';
    case 'truck':
      return 'drive_truck';
    case 'sedan':
    case 'suv':
    case 'jeep':
    case 'pickup':
    default:
      return 'drive_car';
  }
}

/**
 * Computes target joint angles into `out` with zero heap allocations.
 * `seatHeight` (meters above floor) adjusts hip drop cleanly so hips sit flush on furniture.
 */
export function resolveTargetPose(
  out: CharacterTargetPose,
  rawMode: CharacterAnimMode,
  t: number,
  speed = 0,
  seatHeight = 0.44,
  steerAngle = 0,
): CharacterTargetPose {
  const mode: CharacterAnimMode = rawMode === 'ride' ? 'ride_bike' : rawMode;

  // Neutral baseline
  out.bodyY = 0;
  out.bodyRotX = 0;
  out.bodyRotZ = 0;
  out.torsoRotX = 0;
  out.torsoRotY = 0;
  out.torsoRotZ = 0;
  out.headRotX = 0;
  out.headRotY = 0;
  out.headRotZ = 0;
  out.lArmX = 0;
  out.lArmZ = -0.09;
  out.rArmX = 0;
  out.rArmZ = 0.09;
  out.lForearmX = 0.14;
  out.rForearmX = 0.14;
  out.lLegX = 0;
  out.lLegZ = -0.02;
  out.rLegX = 0;
  out.rLegZ = 0.02;
  out.lShinX = 0;
  out.rShinX = 0;
  out.blendRate = 10;

  if (mode === 'idle') {
    const breath = Math.sin(t * 2.1);
    const sway = Math.sin(t * 0.85);
    out.bodyY = breath * 0.011;
    out.torsoRotX = -breath * 0.016;
    out.torsoRotZ = sway * 0.014;
    out.headRotY = Math.sin(t * 0.55) * 0.09;
    out.headRotX = -breath * 0.02;
    out.lArmX = -0.03 + breath * 0.018;
    out.rArmX = 0.02 - breath * 0.018;
    out.lArmZ = -0.1 - Math.max(0, breath) * 0.015;
    out.rArmZ = 0.1 + Math.max(0, breath) * 0.015;
    out.lForearmX = 0.16;
    out.rForearmX = 0.18;
    out.blendRate = 8;
    return out;
  }

  if (mode === 'walk' || mode === 'run' || mode === 'sprint' || mode === 'flee') {
    const isFlee = mode === 'flee';
    const isSprint = mode === 'sprint' || (isFlee && speed > 5.5);
    const isRun = mode === 'run' || isFlee;
    const freq = isSprint ? 13.5 : isRun ? 10.6 : 6.9;
    const stride = isSprint ? 0.84 : isRun ? 0.66 : 0.44;
    const armAmp = isSprint ? 0.9 : isRun ? 0.7 : 0.4;
    const cycle = t * freq;
    const s = Math.sin(cycle);
    const c = Math.cos(cycle);
    const bob = Math.abs(c) * (isSprint ? 0.068 : isRun ? 0.048 : 0.028);

    out.bodyY = bob - (isSprint ? 0.03 : isRun ? 0.015 : 0.006);
    // Forward torso lean toward -Z is negative rotX on upper spine
    out.torsoRotX = -(isSprint ? 0.2 : isRun ? 0.12 : 0.04);
    out.torsoRotY = s * (isSprint ? 0.14 : isRun ? 0.09 : 0.045);
    out.headRotX = -out.torsoRotX * 0.55;
    out.headRotY = -out.torsoRotY * 0.4;

    // Legs: +rotX swings forward (-Z); -shinX bends knee naturally backward
    out.lLegX = s * stride;
    out.rLegX = -s * stride;
    out.lShinX = -(Math.max(0, -c) * (isSprint ? 1.05 : isRun ? 0.78 : 0.46) + Math.max(0, s) * 0.08);
    out.rShinX = -(Math.max(0, c) * (isSprint ? 1.05 : isRun ? 0.78 : 0.46) + Math.max(0, -s) * 0.08);

    out.lArmX = -s * armAmp;
    out.rArmX = s * armAmp;
    out.lArmZ = -0.11 - (isRun ? 0.04 : 0);
    out.rArmZ = 0.11 + (isRun ? 0.04 : 0);
    out.lForearmX = (isSprint ? 1.08 : isRun ? 0.78 : 0.26) + Math.max(0, -s) * 0.24;
    out.rForearmX = (isSprint ? 1.08 : isRun ? 0.78 : 0.26) + Math.max(0, s) * 0.24;
    out.blendRate = isSprint ? 14 : 12;
    return out;
  }

  if (mode === 'jump_takeoff') {
    out.bodyY = -0.14;
    out.torsoRotX = -0.22;
    out.lLegX = 0.52;
    out.rLegX = 0.44;
    out.lShinX = -0.85;
    out.rShinX = -0.72;
    out.lArmX = -0.42;
    out.rArmX = -0.38;
    out.lForearmX = 0.65;
    out.rForearmX = 0.62;
    out.blendRate = 22;
    return out;
  }

  if (mode === 'jump' || mode === 'jump_airborne') {
    out.bodyY = 0.06;
    out.torsoRotX = -0.1;
    out.lLegX = 0.36;
    out.rLegX = -0.2;
    out.lShinX = -0.78;
    out.rShinX = -0.52;
    out.lArmX = 0.68;
    out.rArmX = 0.42;
    out.lArmZ = -0.32;
    out.rArmZ = 0.32;
    out.lForearmX = 0.62;
    out.rForearmX = 0.52;
    out.blendRate = 12;
    return out;
  }

  if (mode === 'jump_land') {
    out.bodyY = -0.18;
    out.torsoRotX = -0.24;
    out.lLegX = 0.62;
    out.rLegX = 0.58;
    out.lShinX = -0.96;
    out.rShinX = -0.92;
    out.lArmX = 0.34;
    out.rArmX = 0.34;
    out.lArmZ = -0.26;
    out.rArmZ = 0.26;
    out.lForearmX = 0.42;
    out.rForearmX = 0.42;
    out.blendRate = 18;
    return out;
  }

  if (mode === 'sit' || mode === 'sit_down' || mode === 'stand_up') {
    // Standing hip center is y = 0.88. Seated thigh bottom radius ~0.07m -> hipY = seatHeight + 0.07
    const hipDrop = Math.max(-0.48, Math.min(-0.24, seatHeight + 0.07 - 0.88));
    const isTransition = mode === 'sit_down' || mode === 'stand_up';
    const sway = Math.sin(t * 1.15);
    out.bodyY = isTransition ? hipDrop * 0.65 : hipDrop;
    out.torsoRotX = mode === 'sit_down' ? -0.2 : mode === 'stand_up' ? -0.26 : -0.04 + Math.sin(t * 1.6) * 0.02;
    out.headRotY = sway * 0.14;
    out.lLegX = isTransition ? 1.12 : 1.48;
    out.rLegX = isTransition ? 1.1 : 1.48;
    out.lLegZ = -0.08;
    out.rLegZ = 0.08;
    out.lShinX = isTransition ? -1.28 : -1.48;
    out.rShinX = isTransition ? -1.28 : -1.48;
    out.lArmX = 0.46;
    out.rArmX = 0.42 + Math.sin(t * 1.4) * 0.05;
    out.lArmZ = -0.14;
    out.rArmZ = 0.14;
    out.lForearmX = 0.82;
    out.rForearmX = 0.88;
    out.blendRate = isTransition ? 7.5 : 8.5;
    return out;
  }

  if (mode === 'mount' || mode === 'dismount') {
    out.bodyY = -0.12;
    out.torsoRotX = -0.16;
    out.lLegX = 0.62;
    out.rLegX = -0.24;
    out.lLegZ = -0.24;
    out.lShinX = -0.78;
    out.rShinX = -0.28;
    out.lArmX = 0.72;
    out.rArmX = 0.62;
    out.lForearmX = 0.52;
    out.rForearmX = 0.52;
    out.blendRate = 12;
    return out;
  }

  // Per-vehicle-class driver/rider fallback poses (upgraded at render time by 2-bone IK solver)
  if (mode === 'ride_bike') {
    const lean = Math.max(-0.22, Math.min(0.22, steerAngle * 0.5));
    out.bodyY = -0.08;
    out.bodyRotZ = lean * 0.35;
    out.torsoRotX = -0.22;
    out.headRotX = 0.16;
    out.headRotY = steerAngle * 0.22;
    out.lArmX = 0.94 - steerAngle * 0.14;
    out.rArmX = 0.94 + steerAngle * 0.14;
    out.lArmZ = -0.18;
    out.rArmZ = 0.18;
    out.lForearmX = 0.46;
    out.rForearmX = 0.46;
    out.lLegX = 0.88;
    out.rLegX = 0.88;
    out.lLegZ = -0.24;
    out.rLegZ = 0.24;
    out.lShinX = -1.16;
    out.rShinX = -1.16;
    out.blendRate = 14;
    return out;
  }

  if (mode === 'ride_scooter') {
    out.bodyY = -0.18;
    out.torsoRotX = -0.08;
    out.headRotX = 0.05;
    out.headRotY = steerAngle * 0.2;
    out.lArmX = 0.82 - steerAngle * 0.12;
    out.rArmX = 0.82 + steerAngle * 0.12;
    out.lArmZ = -0.16;
    out.rArmZ = 0.16;
    out.lForearmX = 0.52;
    out.rForearmX = 0.52;
    out.lLegX = 1.32;
    out.rLegX = 1.32;
    out.lLegZ = -0.08;
    out.rLegZ = 0.08;
    out.lShinX = -1.36;
    out.rShinX = -1.36;
    out.blendRate = 14;
    return out;
  }

  if (mode === 'drive_auto') {
    out.bodyY = -0.32;
    out.torsoRotX = -0.08;
    out.headRotY = steerAngle * 0.2;
    out.lArmX = 0.86 - steerAngle * 0.16;
    out.rArmX = 0.86 + steerAngle * 0.16;
    out.lArmZ = -0.15;
    out.rArmZ = 0.15;
    out.lForearmX = 0.46;
    out.rForearmX = 0.46;
    out.lLegX = 1.28;
    out.rLegX = 1.28;
    out.lLegZ = -0.14;
    out.rLegZ = 0.14;
    out.lShinX = -1.32;
    out.rShinX = -1.32;
    out.blendRate = 14;
    return out;
  }

  if (mode === 'drive_car') {
    out.bodyY = -0.33;
    out.torsoRotX = 0.06;
    out.headRotX = -0.05;
    out.headRotY = steerAngle * 0.24;
    out.lArmX = 0.82 - steerAngle * 0.2;
    out.rArmX = 0.82 + steerAngle * 0.2;
    out.lArmZ = 0.08;
    out.rArmZ = -0.08;
    out.lForearmX = 0.56;
    out.rForearmX = 0.56;
    out.lLegX = 1.38;
    out.rLegX = 1.34;
    out.lLegZ = -0.06;
    out.rLegZ = 0.06;
    out.lShinX = -1.24;
    out.rShinX = -1.18;
    out.blendRate = 14;
    return out;
  }

  if (mode === 'drive_truck') {
    out.bodyY = -0.32;
    out.torsoRotX = -0.02;
    out.headRotY = steerAngle * 0.18;
    out.lArmX = 0.84 - steerAngle * 0.22;
    out.rArmX = 0.84 + steerAngle * 0.22;
    out.lArmZ = 0.06;
    out.rArmZ = -0.06;
    out.lForearmX = 0.52;
    out.rForearmX = 0.52;
    out.lLegX = 1.38;
    out.rLegX = 1.38;
    out.lLegZ = -0.08;
    out.rLegZ = 0.08;
    out.lShinX = -1.36;
    out.rShinX = -1.36;
    out.blendRate = 14;
    return out;
  }

  if (mode === 'work') {
    const wave = Math.sin(t * 2.8);
    out.torsoRotX = -0.1;
    out.headRotX = -0.16;
    out.lArmX = 0.78 + wave * 0.2;
    out.rArmX = 0.82 - wave * 0.2;
    out.lArmZ = -0.14;
    out.rArmZ = 0.14;
    out.lForearmX = 0.84;
    out.rForearmX = 0.82;
    out.blendRate = 10;
    return out;
  }

  if (mode === 'talk') {
    out.torsoRotY = Math.sin(t * 1.4) * 0.06;
    out.headRotY = Math.sin(t * 2.1) * 0.14;
    out.headRotX = Math.sin(t * 3.1) * 0.05;
    out.lArmX = 0.28 + Math.sin(t * 2.4) * 0.18;
    out.rArmX = 0.34 + Math.cos(t * 2.1) * 0.2;
    out.lForearmX = 0.72 + Math.sin(t * 3.2) * 0.14;
    out.rForearmX = 0.78 + Math.cos(t * 2.9) * 0.16;
    out.blendRate = 9;
    return out;
  }

  if (mode === 'alert' || mode === 'search') {
    const scanSpeed = mode === 'search' ? 2.4 : 3.2;
    out.bodyY = -0.025;
    out.torsoRotX = -(mode === 'search' ? 0.12 : 0.06);
    out.headRotY = Math.sin(t * scanSpeed) * (mode === 'search' ? 0.56 : 0.42);
    out.lArmX = 0.4;
    out.rArmX = 0.44;
    out.lArmZ = -0.18;
    out.rArmZ = 0.18;
    out.lForearmX = 0.9;
    out.rForearmX = 0.95;
    out.blendRate = 11;
    return out;
  }

  if (mode === 'surrender') {
    const tremble = Math.sin(t * 14) * 0.02;
    out.bodyY = -0.06;
    out.torsoRotX = -0.06;
    out.headRotX = 0.1;
    out.lArmX = 2.42 + tremble;
    out.rArmX = 2.42 - tremble;
    out.lArmZ = -0.28;
    out.rArmZ = 0.28;
    out.lForearmX = 0.5;
    out.rForearmX = 0.5;
    out.lLegX = 0.12;
    out.rLegX = 0.12;
    out.lShinX = -0.2;
    out.rShinX = -0.2;
    out.blendRate = 11;
    return out;
  }

  if (mode === 'cover') {
    out.bodyY = -0.26;
    out.torsoRotX = -0.28;
    out.headRotX = 0.18;
    out.lLegX = 0.66;
    out.rLegX = 0.56;
    out.lShinX = -1.05;
    out.rShinX = -0.94;
    out.lArmX = 0.64;
    out.rArmX = 0.96;
    out.lForearmX = 0.92;
    out.rForearmX = 0.6;
    out.blendRate = 12;
    return out;
  }

  if (mode === 'block') {
    out.bodyY = -0.05;
    out.torsoRotX = -0.08;
    out.lArmX = 1.24;
    out.rArmX = 1.28;
    out.lArmZ = 0.22;
    out.rArmZ = -0.22;
    out.lForearmX = 1.35;
    out.rForearmX = 1.35;
    out.lLegX = 0.2;
    out.rLegX = -0.2;
    out.lShinX = -0.22;
    out.rShinX = -0.16;
    out.blendRate = 18;
    return out;
  }

  if (mode === 'attack') {
    const swing = Math.sin(t * 22);
    out.bodyY = -0.03;
    out.torsoRotX = -0.14;
    out.torsoRotY = -0.28 + swing * 0.24;
    out.lArmX = 0.9;
    out.rArmX = 1.48 - swing * 0.34;
    out.lForearmX = 1.0;
    out.rForearmX = 0.26;
    out.lLegX = 0.28;
    out.rLegX = -0.28;
    out.lShinX = -0.22;
    out.rShinX = -0.16;
    out.blendRate = 24;
    return out;
  }

  if (mode === 'dodge') {
    out.bodyY = -0.2;
    out.bodyRotZ = Math.sin(t * 10) * 0.22;
    out.torsoRotX = -0.32;
    out.lLegX = 0.62;
    out.rLegX = -0.28;
    out.lShinX = -0.88;
    out.rShinX = -0.56;
    out.lArmX = 0.5;
    out.rArmX = 0.5;
    out.lForearmX = 0.85;
    out.rForearmX = 0.85;
    out.blendRate = 18;
    return out;
  }

  if (mode === 'hit_react') {
    const recoil = Math.sin(t * 20) * 0.08;
    out.bodyY = -0.005;
    out.torsoRotX = 0.28 + recoil;
    out.torsoRotY = 0.22;
    out.headRotX = 0.22;
    out.lArmX = 0.68;
    out.rArmX = 0.46;
    out.lArmZ = -0.36;
    out.rArmZ = 0.34;
    out.lForearmX = 0.65;
    out.rForearmX = 0.55;
    out.lLegX = 0.22;
    out.rLegX = -0.14;
    out.lShinX = -0.44;
    out.rShinX = -0.32;
    out.blendRate = 24;
    return out;
  }

  if (mode === 'knockdown') {
    // Grounded supine/side-braced fall at y ~ 0.17m (~85 deg horizontal tilt, clean floor clearance)
    out.bodyY = -0.71;
    out.bodyRotX = 1.46;
    out.bodyRotZ = 0.14;
    out.torsoRotX = 0.04;
    out.headRotX = 0.14;
    out.lArmX = 0.24;
    out.rArmX = 0.30;
    out.lArmZ = -0.52;
    out.rArmZ = 0.58;
    out.lForearmX = 0.36;
    out.rForearmX = 0.32;
    out.lLegX = 0.18;
    out.rLegX = 0.08;
    out.lShinX = -0.30;
    out.rShinX = -0.18;
    out.blendRate = 20;
    return out;
  }

  if (mode === 'recover') {
    // Pushing off ground onto braced knees & feet without underground foot clipping
    out.bodyY = -0.18;
    out.bodyRotX = 0.16;
    out.torsoRotX = -0.26;
    out.headRotX = 0.14;
    out.lArmX = 0.88;
    out.rArmX = 0.72;
    out.lArmZ = -0.22;
    out.rArmZ = 0.22;
    out.lForearmX = 0.48;
    out.rForearmX = 0.56;
    out.lLegX = 1.24;
    out.rLegX = 0.88;
    out.lShinX = -1.65;
    out.rShinX = -1.28;
    out.blendRate = 11.0;
    return out;
  }

  if (mode === 'arrest') {
    out.bodyY = -0.04;
    out.torsoRotX = -0.06;
    out.lArmX = 1.16;
    out.rArmX = 1.16;
    out.lForearmX = 0.46;
    out.rForearmX = 0.46;
    out.blendRate = 12;
    return out;
  }

  // 'combat'
  out.bodyY = -0.06;
  out.torsoRotX = -0.08;
  out.torsoRotY = -0.12;
  out.lArmX = 0.96;
  out.rArmX = 1.18 + Math.sin(t * 3.5) * 0.05;
  out.lArmZ = -0.16;
  out.rArmZ = 0.14;
  out.lForearmX = 0.78;
  out.rForearmX = 0.54;
  out.lLegX = 0.24;
  out.rLegX = -0.24;
  out.lShinX = -0.26;
  out.rShinX = -0.18;
  out.blendRate = 14;
  return out;
}
