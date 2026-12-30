import * as THREE from 'three';
import { VEHICLE_CATEGORIES } from '../data/vehicles';
import type { VehicleCategory } from '../types/game';
import { createPoseBuffer, type CharacterTargetPose } from './characterPose';
import { VEHICLE_SEAT_ANCHORS, evaluateVehicleSeatClearance } from './vehicleSeatAnchors';

/**
 * Exact CharacterMesh bone segment constants (meters) used by the analytical 2-bone IK solver.
 */
export const RIG_HIP_BASE_Y = 0.88;
export const RIG_TORSO_OFFSET_Y = 0.06;
export const RIG_SHOULDER_X = 0.228;
export const RIG_SHOULDER_Y = 0.455;
export const RIG_UPPER_ARM_LEN = 0.275;
export const RIG_FOREARM_TO_PALM_LEN = 0.272;

export const RIG_HIP_X = 0.098;
export const RIG_HIP_OFFSET_Y = -0.03;
export const RIG_THIGH_LEN = 0.41;
export const RIG_SHIN_TO_SOLE_LEN = 0.427;

export interface ControlTargetPoints {
  leftHand: THREE.Vector3;
  rightHand: THREE.Vector3;
  leftFoot: THREE.Vector3;
  rightFoot: THREE.Vector3;
  footOnGround: boolean;
}

export interface VehicleIkAuditResult {
  category: VehicleCategory;
  leftHandErrorM: number;
  rightHandErrorM: number;
  leftFootErrorM: number;
  rightFootErrorM: number;
  stoppedLeftFootErrorM: number;
  stoppedLeftFootY: number;
  steerTrackedShiftM: number;
  roofClearanceM: number | null;
  valid: boolean;
}

// Reusable scratch vectors (zero per-frame heap allocations!)
const _tmpTargetLocal = new THREE.Vector3();
const _tmpOrigin = new THREE.Vector3();
const _tmpRel = new THREE.Vector3();
const _tmpQuatTorsoInv = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');

/**
 * Computes exact vehicle-local grip & pedal target coordinates for any vehicle class,
 * accounting for steering-wheel rotation, handlebar yaw, and 2-wheeler road foot support.
 */
export function computeVehicleControlTargets(
  category: VehicleCategory,
  steerAngle: number,
  speedMs: number,
  out: ControlTargetPoints,
): ControlTargetPoints {
  const anchor = VEHICLE_SEAT_ANCHORS[category];
  const sp = anchor.steeringPos;

  if (anchor.hasSteeringWheel) {
    // Rotating steering wheel rim tilted by steeringTilt around local X, spun around local Z
    const r = anchor.steeringRadius;
    const wheelSpin = -steerAngle * 2.4;
    const tilt = anchor.steeringTilt;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);

    // Grips sit at ~10-and-2 / 9-and-3 slightly upper rim on the tilted wheel plane
    const lAngle = Math.PI + 0.18 + wheelSpin;
    const rAngle = -0.18 + wheelSpin;

    const lxLocal = Math.cos(lAngle) * r;
    const lyLocal = Math.sin(lAngle) * r;
    out.leftHand.set(
      sp.x + lxLocal,
      sp.y + lyLocal * cosT,
      sp.z + lyLocal * sinT,
    );

    const rxLocal = Math.cos(rAngle) * r;
    const ryLocal = Math.sin(rAngle) * r;
    out.rightHand.set(
      sp.x + rxLocal,
      sp.y + ryLocal * cosT,
      sp.z + ryLocal * sinT,
    );
  } else {
    // Handlebar grips pivot in Y around steeringPos
    const hw = anchor.handlebarHalfWidth;
    const cosS = Math.cos(steerAngle);
    const sinS = Math.sin(steerAngle);
    // Left grip (-hw, 0, 0) rotated by Y = steerAngle
    out.leftHand.set(
      sp.x - hw * cosS,
      sp.y,
      sp.z + hw * sinS,
    );
    // Right grip (+hw, 0, 0) rotated by Y = steerAngle
    out.rightHand.set(
      sp.x + hw * cosS,
      sp.y,
      sp.z - hw * sinS,
    );
  }

  // Right foot stays on footpeg / brake-accelerator floorboard
  out.rightFoot.set(
    anchor.rightFootPedalLocal.x,
    anchor.rightFootPedalLocal.y,
    anchor.rightFootPedalLocal.z,
  );

  // Left foot plants onto road surface y ~ 0.02 when 2-wheeler is stopped!
  const stopped2W = anchor.stoppedGroundFootLocal !== null && Math.abs(speedMs) < 0.48;
  out.footOnGround = stopped2W;
  if (stopped2W && anchor.stoppedGroundFootLocal) {
    out.leftFoot.set(
      anchor.stoppedGroundFootLocal.x,
      anchor.stoppedGroundFootLocal.y,
      anchor.stoppedGroundFootLocal.z,
    );
  } else {
    out.leftFoot.set(
      anchor.leftFootPedalLocal.x,
      anchor.leftFootPedalLocal.y,
      anchor.leftFootPedalLocal.z,
    );
  }

  return out;
}

/**
 * Analytical 2-bone solver for a limb hanging along (0, -1, 0) in XYZ Euler space.
 * Guarantees exact distance-clamped reach (zero hyperextension/stretching) and outward/natural bend.
 */
function solveTwoBoneLimb(
  dx: number,
  dy: number,
  dz: number,
  l1: number,
  l2: number,
  isArm: boolean,
): { rotX: number; rotZ: number; hingeX: number } {
  // Clamp distance gently within [|l1-l2|+0.04, l1+l2-0.012] so limbs never hyperextend
  const rawDist = Math.hypot(dx, dy, dz);
  const minD = Math.abs(l1 - l2) + 0.045;
  const maxD = l1 + l2 - 0.012;
  const d = Math.max(minD, Math.min(maxD, rawDist));

  const scale = rawDist > 1e-4 ? d / rawDist : 1;
  const tx = dx * scale;
  const ty = dy * scale;
  const tz = dz * scale;

  // Law of cosines for interior angle between upper and lower segment
  const cosBend = THREE.MathUtils.clamp(
    (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2),
    -1,
    1,
  );
  const interior = Math.acos(cosBend);
  // Arms fold forward/upward (+X hinge); Legs fold backward/downward (-X hinge)
  const hingeMag = Math.PI - interior;
  const hingeX = isArm ? hingeMag : -hingeMag;

  // Pre-rotation end effector in bone-local frame (0, yL, zL):
  const yL = -(l1 + l2 * Math.cos(hingeX));
  const zL = -l2 * Math.sin(hingeX);

  // Exact XYZ Euler mapping for (0, yL, zL):
  // After Rz(rotZ): (x1, y1, z1) = (-yL*sin(rotZ), yL*cos(rotZ), zL)
  // After Rx(rotX): x2 = x1, and (y2, z2) = rotate2D((y1, z1), rotX)
  const negYL = Math.max(0.05, -yL);
  const sinRz = THREE.MathUtils.clamp(tx / negYL, -0.96, 0.96);
  const rotZ = Math.asin(sinRz);

  const y1 = yL * Math.cos(rotZ);
  const z1 = zL;
  const rotX = Math.atan2(tz, ty) - Math.atan2(z1, y1);

  return { rotX, rotZ, hingeX };
}

const _targetsScratch: ControlTargetPoints = {
  leftHand: new THREE.Vector3(),
  rightHand: new THREE.Vector3(),
  leftFoot: new THREE.Vector3(),
  rightFoot: new THREE.Vector3(),
  footOnGround: false,
};

/**
 * Computes full contact-locked IK pose into `out` with zero heap allocations.
 * Used identically in CharacterMesh (for BOTH player and NPC/traffic/police drivers)
 * and in automated quantitative anchor audits.
 */
export function solveVehicleDriverIk(
  out: CharacterTargetPose,
  category: VehicleCategory,
  steerAngle = 0,
  speedMs = 0,
  accelMs2 = 0,
  leanAngle = 0,
): CharacterTargetPose {
  const anchor = VEHICLE_SEAT_ANCHORS[category];
  computeVehicleControlTargets(category, steerAngle, speedMs, _targetsScratch);

  // Seat hips flush at seatCushionTopY + 0.065m (thigh half-thickness)
  const desiredHipWorldY = anchor.seatCushionTopY + 0.065;
  const bodyY = desiredHipWorldY - (anchor.driverRootPos.y + RIG_HIP_BASE_Y);
  const hipBaseY = anchor.driverRootPos.y + RIG_HIP_BASE_Y + bodyY;

  // Dynamic torso lean responds subtly to acceleration/braking and steering turns
  const accelLean = THREE.MathUtils.clamp(-accelMs2 * 0.012, -0.08, 0.08);
  const torsoRotX = anchor.driverTorsoPitch + accelLean;
  const torsoRotZ = anchor.hasSteeringWheel
    ? THREE.MathUtils.clamp(-steerAngle * 0.08, -0.06, 0.06)
    : THREE.MathUtils.clamp(leanAngle * 0.25, -0.08, 0.08);
  const torsoRotY = THREE.MathUtils.clamp(steerAngle * 0.08, -0.1, 0.1);

  out.bodyY = bodyY;
  out.bodyRotX = 0;
  out.bodyRotZ = anchor.hasSteeringWheel ? 0 : THREE.MathUtils.clamp(leanAngle * 0.2, -0.08, 0.08);
  out.torsoRotX = torsoRotX;
  out.torsoRotY = torsoRotY;
  out.torsoRotZ = torsoRotZ;
  out.headRotX = -torsoRotX * 0.7;
  out.headRotY = steerAngle * 0.22;
  out.headRotZ = -torsoRotZ * 0.5;
  out.blendRate = 20;

  // Solve torso inverse rotation so hand targets convert accurately into torso-local coordinates
  _tmpEuler.set(torsoRotX, torsoRotY, torsoRotZ, 'XYZ');
  _tmpQuatTorsoInv.setFromEuler(_tmpEuler).invert();
  const torsoWorldX = anchor.driverRootPos.x;
  const torsoWorldY = hipBaseY + RIG_TORSO_OFFSET_Y;
  const torsoWorldZ = anchor.driverRootPos.z;

  // Left arm IK
  _tmpTargetLocal
    .set(
      _targetsScratch.leftHand.x - torsoWorldX,
      _targetsScratch.leftHand.y - torsoWorldY,
      _targetsScratch.leftHand.z - torsoWorldZ,
    )
    .applyQuaternion(_tmpQuatTorsoInv);
  _tmpOrigin.set(-RIG_SHOULDER_X, RIG_SHOULDER_Y, 0);
  _tmpRel.subVectors(_tmpTargetLocal, _tmpOrigin);
  const lArmIk = solveTwoBoneLimb(
    _tmpRel.x,
    _tmpRel.y,
    _tmpRel.z,
    RIG_UPPER_ARM_LEN,
    RIG_FOREARM_TO_PALM_LEN,
    true,
  );
  out.lArmX = lArmIk.rotX;
  out.lArmZ = lArmIk.rotZ;
  out.lForearmX = lArmIk.hingeX;

  // Right arm IK
  _tmpTargetLocal
    .set(
      _targetsScratch.rightHand.x - torsoWorldX,
      _targetsScratch.rightHand.y - torsoWorldY,
      _targetsScratch.rightHand.z - torsoWorldZ,
    )
    .applyQuaternion(_tmpQuatTorsoInv);
  _tmpOrigin.set(RIG_SHOULDER_X, RIG_SHOULDER_Y, 0);
  _tmpRel.subVectors(_tmpTargetLocal, _tmpOrigin);
  const rArmIk = solveTwoBoneLimb(
    _tmpRel.x,
    _tmpRel.y,
    _tmpRel.z,
    RIG_UPPER_ARM_LEN,
    RIG_FOREARM_TO_PALM_LEN,
    true,
  );
  out.rArmX = rArmIk.rotX;
  out.rArmZ = rArmIk.rotZ;
  out.rForearmX = rArmIk.hingeX;

  // Legs attach directly to bodyRef (hips), NOT torsoRef!
  const lHipX = anchor.driverRootPos.x - RIG_HIP_X;
  const rHipX = anchor.driverRootPos.x + RIG_HIP_X;
  const hipJointY = hipBaseY + RIG_HIP_OFFSET_Y;
  const hipJointZ = anchor.driverRootPos.z;

  const lLegIk = solveTwoBoneLimb(
    _targetsScratch.leftFoot.x - lHipX,
    _targetsScratch.leftFoot.y - hipJointY,
    _targetsScratch.leftFoot.z - hipJointZ,
    RIG_THIGH_LEN,
    RIG_SHIN_TO_SOLE_LEN,
    false,
  );
  out.lLegX = lLegIk.rotX;
  out.lLegZ = lLegIk.rotZ;
  out.lShinX = lLegIk.hingeX;

  const rLegIk = solveTwoBoneLimb(
    _targetsScratch.rightFoot.x - rHipX,
    _targetsScratch.rightFoot.y - hipJointY,
    _targetsScratch.rightFoot.z - hipJointZ,
    RIG_THIGH_LEN,
    RIG_SHIN_TO_SOLE_LEN,
    false,
  );
  out.rLegX = rLegIk.rotX;
  out.rLegZ = rLegIk.rotZ;
  out.rShinX = rLegIk.hingeX;

  return out;
}

/**
 * Forward-kinematics exact verification harness constructing real THREE.Object3D
 * transform hierarchies identical to CharacterMesh.tsx to measure exact world-space
 * distance error (in meters) between solved hand/foot joints and vehicle anchors.
 */
function measurePoseEndEffectors(category: VehicleCategory, pose: CharacterTargetPose) {
  const anchor = VEHICLE_SEAT_ANCHORS[category];
  const root = new THREE.Group();
  root.position.set(anchor.driverRootPos.x, anchor.driverRootPos.y, anchor.driverRootPos.z);

  const body = new THREE.Group();
  body.position.set(0, RIG_HIP_BASE_Y + pose.bodyY, 0);
  body.rotation.set(pose.bodyRotX, 0, pose.bodyRotZ);
  root.add(body);

  const torso = new THREE.Group();
  torso.position.set(0, RIG_TORSO_OFFSET_Y, 0);
  torso.rotation.set(pose.torsoRotX, pose.torsoRotY, pose.torsoRotZ);
  body.add(torso);

  const makeArm = (sx: number, ax: number, az: number, fx: number) => {
    const arm = new THREE.Group();
    arm.position.set(sx, RIG_SHOULDER_Y, 0);
    arm.rotation.set(ax, 0, az);
    torso.add(arm);
    const fore = new THREE.Group();
    fore.position.set(0, -RIG_UPPER_ARM_LEN, 0);
    fore.rotation.set(fx, 0, 0);
    arm.add(fore);
    const palm = new THREE.Object3D();
    palm.position.set(0, -RIG_FOREARM_TO_PALM_LEN, 0);
    fore.add(palm);
    return palm;
  };

  const makeLeg = (hx: number, lx: number, lz: number, sx: number) => {
    const leg = new THREE.Group();
    leg.position.set(hx, RIG_HIP_OFFSET_Y, 0);
    leg.rotation.set(lx, 0, lz);
    body.add(leg);
    const shin = new THREE.Group();
    shin.position.set(0, -RIG_THIGH_LEN, 0);
    shin.rotation.set(sx, 0, 0);
    leg.add(shin);
    const sole = new THREE.Object3D();
    sole.position.set(0, -RIG_SHIN_TO_SOLE_LEN, 0);
    shin.add(sole);
    return sole;
  };

  const lPalm = makeArm(-RIG_SHOULDER_X, pose.lArmX, pose.lArmZ, pose.lForearmX);
  const rPalm = makeArm(RIG_SHOULDER_X, pose.rArmX, pose.rArmZ, pose.rForearmX);
  const lSole = makeLeg(-RIG_HIP_X, pose.lLegX, pose.lLegZ, pose.lShinX);
  const rSole = makeLeg(RIG_HIP_X, pose.rLegX, pose.rLegZ, pose.rShinX);

  root.updateMatrixWorld(true);
  return {
    lHand: lPalm.getWorldPosition(new THREE.Vector3()),
    rHand: rPalm.getWorldPosition(new THREE.Vector3()),
    lFoot: lSole.getWorldPosition(new THREE.Vector3()),
    rFoot: rSole.getWorldPosition(new THREE.Vector3()),
  };
}

export function evaluateVehicleIkContacts(category: VehicleCategory): VehicleIkAuditResult {
  const pose = createPoseBuffer();
  const targets: ControlTargetPoints = {
    leftHand: new THREE.Vector3(),
    rightHand: new THREE.Vector3(),
    leftFoot: new THREE.Vector3(),
    rightFoot: new THREE.Vector3(),
    footOnGround: false,
  };

  // 1. Moving state (speed 6 m/s, slight steering 0.28 rad)
  solveVehicleDriverIk(pose, category, 0.28, 6.0, 0, 0);
  computeVehicleControlTargets(category, 0.28, 6.0, targets);
  const fkMove = measurePoseEndEffectors(category, pose);

  const leftHandErrorM = fkMove.lHand.distanceTo(targets.leftHand);
  const rightHandErrorM = fkMove.rHand.distanceTo(targets.rightHand);
  const leftFootErrorM = fkMove.lFoot.distanceTo(targets.leftFoot);
  const rightFootErrorM = fkMove.rFoot.distanceTo(targets.rightFoot);

  // Measure left hand tracking across steer change (0 -> 0.4 rad)
  const pose0 = createPoseBuffer();
  solveVehicleDriverIk(pose0, category, -0.35, 6.0, 0, 0);
  const fk0 = measurePoseEndEffectors(category, pose0);
  const steerTrackedShiftM = fk0.lHand.distanceTo(fkMove.lHand);

  // 2. Stopped state (verifies 2W rider's left foot reaches ground y ~ 0.02!)
  solveVehicleDriverIk(pose, category, 0, 0, 0, 0);
  computeVehicleControlTargets(category, 0, 0, targets);
  const fkStop = measurePoseEndEffectors(category, pose);
  const stoppedLeftFootErrorM = fkStop.lFoot.distanceTo(targets.leftFoot);
  const stoppedLeftFootY = fkStop.lFoot.y;

  const seatClear = evaluateVehicleSeatClearance(category);

  const valid =
    leftHandErrorM < 0.028 &&
    rightHandErrorM < 0.028 &&
    leftFootErrorM < 0.028 &&
    rightFootErrorM < 0.028 &&
    stoppedLeftFootErrorM < 0.028 &&
    steerTrackedShiftM > 0.02 &&
    seatClear.valid;

  return {
    category,
    leftHandErrorM,
    rightHandErrorM,
    leftFootErrorM,
    rightFootErrorM,
    stoppedLeftFootErrorM,
    stoppedLeftFootY,
    steerTrackedShiftM,
    roofClearanceM: seatClear.roofClearanceM,
    valid,
  };
}

export function evaluateAllVehicleIkContacts(): VehicleIkAuditResult[] {
  return VEHICLE_CATEGORIES.map((cat) => evaluateVehicleIkContacts(cat));
}
