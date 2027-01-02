import * as THREE from 'three';

const toTarget = new THREE.Vector3();
const upperPoint = new THREE.Vector3();
const middlePoint = new THREE.Vector3();
const endPoint = new THREE.Vector3();
const direction = new THREE.Vector3();
const bend = new THREE.Vector3();
const elbow = new THREE.Vector3();
const targetWorld = new THREE.Vector3();
const poleWorld = new THREE.Vector3();
const turn = new THREE.Quaternion();
const parentOrientation = new THREE.Quaternion();
const localTurn = new THREE.Quaternion();
const from = new THREE.Vector3();
const to = new THREE.Vector3();

function aimJoint(joint: THREE.Bone, child: THREE.Bone, target: THREE.Vector3) {
  joint.getWorldPosition(from);
  child.getWorldPosition(to).sub(from).normalize();
  from.copy(target).sub(joint.getWorldPosition(upperPoint)).normalize();
  turn.setFromUnitVectors(to, from);
  joint.parent!.getWorldQuaternion(parentOrientation);
  localTurn.copy(parentOrientation).invert().multiply(turn).multiply(parentOrientation);
  joint.quaternion.premultiply(localTurn);
  joint.updateWorldMatrix(false, true);
}

export function poseLimb(scene: THREE.Object3D, joints: readonly [THREE.Bone, THREE.Bone, THREE.Bone],
  target: THREE.Vector3, pole: THREE.Vector3) {
  const [upper, middle, end] = joints;
  scene.localToWorld(targetWorld.copy(target));
  scene.localToWorld(poleWorld.copy(pole));
  upper.getWorldPosition(upperPoint);
  middle.getWorldPosition(middlePoint);
  end.getWorldPosition(endPoint);
  const lengthA = upperPoint.distanceTo(middlePoint);
  const lengthB = middlePoint.distanceTo(endPoint);
  toTarget.copy(targetWorld).sub(upperPoint);
  const reach = THREE.MathUtils.clamp(toTarget.length(), Math.abs(lengthA - lengthB) + 0.001, lengthA + lengthB - 0.001);
  direction.copy(toTarget).normalize();
  bend.copy(poleWorld).sub(upperPoint);
  bend.addScaledVector(direction, -bend.dot(direction)).normalize();
  const projected = (lengthA ** 2 - lengthB ** 2 + reach ** 2) / (2 * reach);
  const height = Math.sqrt(Math.max(0, lengthA ** 2 - projected ** 2));
  elbow.copy(upperPoint).addScaledVector(direction, projected).addScaledVector(bend, height);
  targetWorld.copy(upperPoint).addScaledVector(direction, reach);
  aimJoint(upper, middle, elbow);
  aimJoint(middle, end, targetWorld);
}

export function getBiped(scene: THREE.Object3D) {
  const get = (name: string) => scene.getObjectByName(name) as THREE.Bone;
  const chain = (names: [string, string, string], side: string) =>
    [get(`${names[0]}_${side}`), get(`${names[1]}_${side}`), get(`${names[2]}_${side}`)] as const;
  const hips = get('hips');
  const spine = get('spine');
  const head = get('head');
  const leftArm = chain(['upperarm', 'forearm', 'hand'], 'L');
  const rightArm = chain(['upperarm', 'forearm', 'hand'], 'R');
  const leftLeg = chain(['thigh', 'calf', 'foot'], 'L');
  const rightLeg = chain(['thigh', 'calf', 'foot'], 'R');
  const rest = [hips, spine, get('spine1'), get('chest'), get('shoulder_L'), get('shoulder_R'), head,
    ...leftArm, ...rightArm, ...leftLeg, ...rightLeg].map((bone) => ({ bone, rotation: bone.quaternion.clone() }));
  return { hips, spine, head, leftArm, rightArm, leftLeg, rightLeg, rest,
    target: new THREE.Vector3(), pole: new THREE.Vector3() };
}


// The three imported arm segments end at the wrist. Use the knuckle as
// the end effector while driving so the steering rim crosses the palm.
export function driverRig(scene:THREE.Object3D){
  const pose=getBiped(scene);
  for(const side of ['L','R']){
    for(const digit of ['index','middle','ring','pinky']){
      for(let segment=1;segment<=3;segment++){
        const finger=scene.getObjectByName(digit+'_0'+segment+'_'+side);
        finger?.rotateX(segment===1?-.55:segment===2?-.91:-.42);
      }
    }
  }
  const grip=(side:string,arm:typeof pose.leftArm)=>[
    arm[0],arm[1],(scene.getObjectByName('middle_01_'+side) as THREE.Bone)??arm[2]
  ] as const;
  return {...pose,leftGrip:grip('L',pose.leftArm),rightGrip:grip('R',pose.rightArm)};
}
