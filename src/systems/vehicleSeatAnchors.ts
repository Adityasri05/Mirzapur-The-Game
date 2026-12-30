import type { VehicleCategory } from '../types/game';
import {
  createPoseBuffer,
  mapVehicleCategoryToDriverMode,
  resolveTargetPose,
  type VehicleDriverPoseMode,
} from './characterPose';

export interface Vec3Anchor {
  x: number;
  y: number;
  z: number;
}

export interface VehicleSeatAnchorSpec {
  category: VehicleCategory;
  /** Local-space CharacterMesh root position inside VehicleMesh bounce group */
  driverRootPos: Vec3Anchor;
  /** Exact height of seat cushion top above vehicle ground plane (y = 0) */
  seatCushionTopY: number;
  /** Underside height of cabin roof above vehicle ground plane (null = open air) */
  roofUndersideY: number | null;
  /** Vertical window opening range (null = open air) */
  windowBandY: [number, number] | null;
  /** Steering wheel center or handlebar center in local vehicle coords */
  steeringPos: Vec3Anchor;
  /** Radius of steering wheel rim in meters (0 for handlebars) */
  steeringRadius: number;
  /** Steering column X-tilt in radians (matches DashboardAndWheel rotation.x) */
  steeringTilt: number;
  /** Half-width of handlebar grip span (0 for steering wheel vehicles) */
  handlebarHalfWidth: number;
  /** Whether steering control is a rotating steering wheel (vs handlebar) */
  hasSteeringWheel: boolean;
  /** Local-space left foot pedal / peg / floorboard contact point */
  leftFootPedalLocal: Vec3Anchor;
  /** Local-space right foot pedal / peg / floorboard contact point */
  rightFootPedalLocal: Vec3Anchor;
  /** Local-space road support foot point when stopped on 2-wheeler (null for 3/4W) */
  stoppedGroundFootLocal: Vec3Anchor | null;
  /** Driver door hinge local pivot for 4-wheelers (null for open 2W/3W) */
  doorHingeLocal: Vec3Anchor | null;
  /** Indian driving side convention: 'center' for 2/3-wheelers, 'rhd' (+X) for 4-wheelers */
  driveSide: 'center' | 'rhd';
  driverPose: VehicleDriverPoseMode;
  /** Ergonomic forward spine pitch in radians (-Z forward lean < 0, slight recline > 0) */
  driverTorsoPitch: number;
  exitSideX: number;
}

/**
 * Authoritative local-space seat, steering, pedal, door & cabin clearance geometry
 * for ALL 8 drivable classes. Shared identically by VehicleMesh, vehicleIk,
 * VehicleFleetSystem, TrafficSystem, PolicePursuitSystem, and automated audits.
 */
export const VEHICLE_SEAT_ANCHORS: Record<VehicleCategory, VehicleSeatAnchorSpec> = {
  motorcycle: {
    category: 'motorcycle',
    driverRootPos: { x: 0, y: 0.02, z: 0.05 },
    seatCushionTopY: 0.78,
    roofUndersideY: null,
    windowBandY: null,
    steeringPos: { x: 0, y: 1.0, z: -0.44 },
    steeringRadius: 0,
    steeringTilt: 0,
    handlebarHalfWidth: 0.29,
    hasSteeringWheel: false,
    leftFootPedalLocal: { x: -0.26, y: 0.39, z: -0.02 },
    rightFootPedalLocal: { x: 0.26, y: 0.39, z: -0.02 },
    stoppedGroundFootLocal: { x: -0.28, y: 0.02, z: 0.04 },
    doorHingeLocal: null,
    driveSide: 'center',
    driverPose: 'ride_bike',
    driverTorsoPitch: -0.34,
    exitSideX: -0.95,
  },
  scooter: {
    category: 'scooter',
    driverRootPos: { x: 0, y: 0.04, z: -0.02 },
    seatCushionTopY: 0.74,
    roofUndersideY: null,
    windowBandY: null,
    steeringPos: { x: 0, y: 0.92, z: -0.44 },
    steeringRadius: 0,
    steeringTilt: 0,
    handlebarHalfWidth: 0.27,
    hasSteeringWheel: false,
    leftFootPedalLocal: { x: -0.15, y: 0.36, z: -0.22 },
    rightFootPedalLocal: { x: 0.15, y: 0.36, z: -0.22 },
    stoppedGroundFootLocal: { x: -0.28, y: 0.02, z: -0.02 },
    doorHingeLocal: null,
    driveSide: 'center',
    driverPose: 'ride_scooter',
    driverTorsoPitch: -0.24,
    exitSideX: -0.85,
  },
  auto: {
    category: 'auto',
    driverRootPos: { x: 0, y: 0.06, z: -0.34 },
    seatCushionTopY: 0.62,
    roofUndersideY: 1.66,
    windowBandY: [0.84, 1.62],
    steeringPos: { x: 0, y: 0.88, z: -0.78 },
    steeringRadius: 0,
    steeringTilt: 0,
    handlebarHalfWidth: 0.25,
    hasSteeringWheel: false,
    leftFootPedalLocal: { x: -0.16, y: 0.49, z: -0.68 },
    rightFootPedalLocal: { x: 0.18, y: 0.49, z: -0.68 },
    stoppedGroundFootLocal: null,
    doorHingeLocal: null,
    driveSide: 'center',
    driverPose: 'drive_auto',
    driverTorsoPitch: -0.18,
    exitSideX: -1.05,
  },
  sedan: {
    category: 'sedan',
    driverRootPos: { x: 0.38, y: -0.07, z: -0.14 },
    seatCushionTopY: 0.45,
    roofUndersideY: 1.44,
    windowBandY: [0.84, 1.4],
    steeringPos: { x: 0.38, y: 0.8, z: -0.58 },
    steeringRadius: 0.16,
    steeringTilt: -0.45,
    handlebarHalfWidth: 0,
    hasSteeringWheel: true,
    leftFootPedalLocal: { x: 0.28, y: 0.4, z: -0.62 },
    rightFootPedalLocal: { x: 0.48, y: 0.4, z: -0.64 },
    stoppedGroundFootLocal: null,
    doorHingeLocal: { x: 0.84, y: 0.68, z: -0.56 },
    driveSide: 'rhd',
    driverPose: 'drive_car',
    driverTorsoPitch: -0.1,
    exitSideX: 1.35,
  },
  suv: {
    category: 'suv',
    driverRootPos: { x: 0.42, y: 0.26, z: -0.2 },
    seatCushionTopY: 0.78,
    roofUndersideY: 1.82,
    windowBandY: [1.12, 1.78],
    steeringPos: { x: 0.42, y: 1.12, z: -0.68 },
    steeringRadius: 0.16,
    steeringTilt: -0.45,
    handlebarHalfWidth: 0,
    hasSteeringWheel: true,
    leftFootPedalLocal: { x: 0.32, y: 0.64, z: -0.72 },
    rightFootPedalLocal: { x: 0.52, y: 0.64, z: -0.74 },
    stoppedGroundFootLocal: null,
    doorHingeLocal: { x: 0.91, y: 0.92, z: -0.68 },
    driveSide: 'rhd',
    driverPose: 'drive_car',
    driverTorsoPitch: -0.12,
    exitSideX: 1.48,
  },
  jeep: {
    category: 'jeep',
    driverRootPos: { x: 0.4, y: 0.24, z: -0.02 },
    seatCushionTopY: 0.76,
    roofUndersideY: 1.8,
    windowBandY: [1.08, 1.76],
    steeringPos: { x: 0.4, y: 1.1, z: -0.5 },
    steeringRadius: 0.16,
    steeringTilt: -0.45,
    handlebarHalfWidth: 0,
    hasSteeringWheel: true,
    leftFootPedalLocal: { x: 0.3, y: 0.62, z: -0.54 },
    rightFootPedalLocal: { x: 0.5, y: 0.62, z: -0.56 },
    stoppedGroundFootLocal: null,
    doorHingeLocal: { x: 0.84, y: 0.9, z: -0.48 },
    driveSide: 'rhd',
    driverPose: 'drive_car',
    driverTorsoPitch: -0.12,
    exitSideX: 1.38,
  },
  pickup: {
    category: 'pickup',
    driverRootPos: { x: 0.4, y: 0.22, z: -0.56 },
    seatCushionTopY: 0.74,
    roofUndersideY: 1.76,
    windowBandY: [1.06, 1.72],
    steeringPos: { x: 0.4, y: 1.08, z: -1.04 },
    steeringRadius: 0.16,
    steeringTilt: -0.45,
    handlebarHalfWidth: 0,
    hasSteeringWheel: true,
    leftFootPedalLocal: { x: 0.3, y: 0.62, z: -1.06 },
    rightFootPedalLocal: { x: 0.5, y: 0.62, z: -1.08 },
    stoppedGroundFootLocal: null,
    doorHingeLocal: { x: 0.88, y: 0.88, z: -1.0 },
    driveSide: 'rhd',
    driverPose: 'drive_car',
    driverTorsoPitch: -0.12,
    exitSideX: 1.44,
  },
  truck: {
    category: 'truck',
    driverRootPos: { x: 0.56, y: 1.08, z: -2.32 },
    seatCushionTopY: 1.62,
    roofUndersideY: 2.74,
    windowBandY: [1.88, 2.66],
    steeringPos: { x: 0.56, y: 1.98, z: -2.8 },
    steeringRadius: 0.18,
    steeringTilt: -0.45,
    handlebarHalfWidth: 0,
    hasSteeringWheel: true,
    leftFootPedalLocal: { x: 0.45, y: 1.44, z: -2.82 },
    rightFootPedalLocal: { x: 0.66, y: 1.44, z: -2.84 },
    stoppedGroundFootLocal: null,
    doorHingeLocal: { x: 1.11, y: 1.84, z: -2.95 },
    driveSide: 'rhd',
    driverPose: 'drive_truck',
    driverTorsoPitch: -0.14,
    exitSideX: 1.8,
  },
};

export interface SeatClearanceResult {
  category: VehicleCategory;
  driverPose: VehicleDriverPoseMode;
  hipY: number;
  headCenterY: number;
  crownY: number;
  roofUndersideY: number | null;
  roofClearanceM: number | null;
  visibleInWindow: boolean;
  valid: boolean;
}

/**
 * Pure geometric audit proving driver sits flush, never clips roof, and is visible through glass.
 */
export function evaluateVehicleSeatClearance(category: VehicleCategory): SeatClearanceResult {
  const anchor = VEHICLE_SEAT_ANCHORS[category];
  const pose = resolveTargetPose(
    createPoseBuffer(),
    mapVehicleCategoryToDriverMode(category),
    0,
    0,
    anchor.seatCushionTopY,
    0,
  );
  const hipY = anchor.driverRootPos.y + 0.88 + pose.bodyY;
  const cosT = Math.cos(anchor.driverTorsoPitch);
  const headCenterY = hipY + (0.06 + 0.715) * cosT;
  const crownY = headCenterY + 0.14;
  const roofClearanceM =
    anchor.roofUndersideY !== null ? anchor.roofUndersideY - crownY : null;
  const visibleInWindow =
    anchor.windowBandY === null
      ? true
      : headCenterY >= anchor.windowBandY[0] && headCenterY <= anchor.windowBandY[1];

  const valid =
    (anchor.driveSide === 'center' ? Math.abs(anchor.driverRootPos.x) < 0.01 : anchor.driverRootPos.x > 0.3) &&
    (roofClearanceM === null || roofClearanceM >= 0.04) &&
    visibleInWindow;

  return {
    category,
    driverPose: anchor.driverPose,
    hipY,
    headCenterY,
    crownY,
    roofUndersideY: anchor.roofUndersideY,
    roofClearanceM,
    visibleInWindow,
    valid,
  };
}
