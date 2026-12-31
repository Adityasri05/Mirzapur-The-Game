import { memo, useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { useGameModel } from '../../engine/modelAssets';
import { getSharedContactShadowMaterial, getSharedStandardMaterial, getSharedUnitGeo } from '../../engine/materialRegistry';
import { liveWorld } from '../../systems/liveWorld';
import { CharacterMesh as ProceduralCharacter, type CharacterAnimMode, type CharacterMeshProps } from './ProceduralCharacterMesh';
export type { CharacterAnimMode, CharacterAnimLod, CharacterAnimState, CharacterMeshProps } from './ProceduralCharacterMesh';
import { VEHICLE_MODELS, VEHICLE_STEERING_LIMIT } from '../../data/vehicleModels';
import type { VehicleCategory, WeaponId } from '../../types/game';
import { getSharedHumanAssetBank } from '../../systems/humanModelBuilder';

type CharacterAsset = 'walker' | 'crowd' | 'elder' | 'hiker';
type ClipName = 'idle' | 'walk' | 'look_around' | 'wave';
type ModelProps = CharacterMeshProps & {
  characterAsset: CharacterAsset;
  speed?: () => number;
  attackSequence?: number;
};

const onFootClips: Partial<Record<CharacterAnimMode, ClipName>> = {
  idle: 'idle', walk: 'walk',
  talk: 'look_around', work: 'idle', alert: 'look_around', search: 'look_around',
};
const shadow = getSharedContactShadowMaterial(0.46);
const singleAction = new Set<CharacterAnimMode>([
  'jump', 'jump_takeoff', 'jump_land', 'attack', 'dodge', 'sit_down', 'stand_up',
  'hit_react', 'knockdown', 'recover', 'mount', 'dismount',
]);

// Three otherwise skins every vertex on the CPU the first time each copy
// enters the frustum. Compute a padded bind-pose bound once per rig geometry.
const rigBounds=new WeakMap<THREE.BufferGeometry,THREE.Sphere>();
function useCharacterRig(asset: GLTF, color: string, shadowsEnabled = false, pants = "#354358") {
  const rig = useMemo(() => {
    const scene = clone(asset.scene);
    scene.updateMatrixWorld(true);
    // Three walks hidden skeletons even though animation playback is paused.
    // Skip only the renderer traversal. Explicit pose and IK updates still run.
    const propagate=scene.updateMatrixWorld;
    let skipped=false;
    scene.updateMatrixWorld=function(force){
      for(let p:THREE.Object3D|null=this;p;p=p.parent){
        if(!p.visible){skipped=true;return}
      }
      propagate.call(this,skipped||force);
      skipped=false;
    };
    const materials: THREE.MeshStandardMaterial[] = [];
    const meshes: THREE.SkinnedMesh[] = [];
    scene.traverse((part) => {
      if (!(part instanceof THREE.SkinnedMesh)) return;
      let sphere=rigBounds.get(part.geometry);
      if(!sphere){
        part.computeBoundingSphere();
        sphere=part.boundingSphere!.clone();
        sphere.radius*=1.75;
        rigBounds.set(part.geometry,sphere);
      }
      part.boundingSphere=sphere.clone();
      meshes.push(part);
      if (!(part.material instanceof THREE.MeshStandardMaterial)) return;
      const material = part.material.clone();
      // Mask clothing in bind space so the tint follows the animated torso.
      const geometry = part.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const bounds = geometry.boundingBox!;
      const size = bounds.getSize(new THREE.Vector3());
      material.onBeforeCompile = (shader) => {
        shader.uniforms.trouserColor = { value: new THREE.Color(pants) };
        shader.uniforms.fabricColor = { value: new THREE.Color(color) };
        shader.uniforms.bodyMin = { value: bounds.min };
        shader.uniforms.bodySize = { value: size };
        shader.vertexShader = `uniform vec3 bodyMin, bodySize;
          varying float garmentX; varying float fabricMask, denimMask, garmentHeight;
          ` + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec3 bindPos = (position - bodyMin) / bodySize;
          garmentHeight = bindPos.y; garmentX=bindPos.x;
          denimMask = smoothstep(0.06, 0.12, bindPos.y) * (1.0 - smoothstep(0.43, 0.50, bindPos.y));
          fabricMask = smoothstep(0.49, 0.54, bindPos.y)
            * (1.0 - smoothstep(0.78, 0.83, bindPos.y))
            * (1.0 - smoothstep(0.28, 0.38, abs(bindPos.x - 0.5)));
        `);
        shader.fragmentShader = `uniform vec3 fabricColor, trouserColor;
          varying float garmentX; varying float fabricMask, denimMask, garmentHeight;
          ` + shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          float luminance = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = mix(diffuseColor.rgb, trouserColor * (0.16 + 1.6 * luminance), denimMask * 0.52);
          diffuseColor.rgb = mix(diffuseColor.rgb, fabricColor * (0.10 + 1.7 * luminance), fabricMask * 0.83);
          float seam = 1.0-smoothstep(.002,.007,abs(garmentX-.5));
          float stripe = smoothstep(.81,.98,cos(garmentHeight*181.));
          float check = smoothstep(.77,.95,cos(garmentX*122.));
          float closeup=1.0-smoothstep(.002,.012,fwidth(garmentHeight));
          if(fabricColor.r>fabricColor.b)
            diffuseColor.rgb*=1.-closeup*fabricMask*(.21*stripe+.19*check+.35*seam);
          diffuseColor.rgb*=1.-denimMask*.28*(1.-smoothstep(.002,.009,abs(garmentHeight-.125)));
          float piping = 1.0 - smoothstep(.004,.008,abs(garmentHeight-.696));
          float hem = 1.0 - smoothstep(.01,.02,abs(garmentHeight-.545));
          diffuseColor.rgb *= 1.0 - hem * fabricMask * .32;
          if (fabricColor.b > fabricColor.r) diffuseColor.rgb += vec3(.15,.14,.11) * piping * fabricMask;
        `);
      };
      part.material = material;
      materials.push(material);
    });
    return { scene, meshes, materials };
  }, [asset, color, pants]);
  useEffect(() => {
    for (const mesh of rig.meshes) mesh.castShadow = shadowsEnabled;
  }, [rig, shadowsEnabled]);
  useEffect(() => () => {
    for (const material of rig.materials) material.dispose();
    for (const skeleton of new Set(rig.meshes.map((mesh) => mesh.skeleton))) skeleton.dispose();
  }, [rig]);
  return rig;
}

function Headwear({scene,appearance}:{scene:THREE.Object3D;appearance:CharacterMeshProps['appearance']}) {
  const type=appearance?.headgear;
  const head=scene.getObjectByName('head');
  if (!type || type==='none' || !head) return null;
  const hard=type==='helmet', cap=type==='cap';
  const cloth=getSharedStandardMaterial({color:hard?'#272f37':cap?'#344760':appearance?.scarfColor??'#b95224',roughness:hard?.28:.94});
  return createPortal(<group position={[0,.165,0]}>
    <mesh geometry={getSharedUnitGeo('sphere10')} material={cloth}
      scale={hard?[.138,.137,.153]:[.132,cap?.078:.099,.146]}/>
    {cap && <mesh geometry={getSharedUnitGeo('sphere10')} material={cloth} position={[0,-.03,.126]} scale={[.102,.014,.093]}/>}
    {hard && <mesh geometry={getSharedUnitGeo('sphere10')} material={getSharedStandardMaterial({color:'#14232f',roughness:.15})}
      position={[0,-.038,.072]} scale={[.13,.057,.109]}/>}
    {!cap && !hard && <mesh geometry={getSharedUnitGeo('sphere10')} material={cloth}
      position={[0,.025,-.013]} rotation={[0,0,.29]} scale={[.14,.073,.143]}/>}
  </group>,head);
}

function AnimatedCharacter({ asset, mode = 'idle', shirtColor, pantsColor, appearance, animate = true, weaponId,
  phaseOffset = 0, shadowsEnabled, showContactShadow = true, seatHeight = 0.44,
  animStateRef, lodTier = 'full' }: ModelProps & { asset: GLTF }) {
  const rig = useCharacterRig(asset, shirtColor, shadowsEnabled, pantsColor);
  const mixer = useMemo(() => new THREE.AnimationMixer(rig.scene), [rig]);
  const active = useRef<THREE.AnimationAction | null>(null);
  const walkingRate = useRef(1);
  const sampleTime = useRef(0);
  const currentMode = useRef<CharacterAnimMode | null>(null);
  const currentWeapon = useRef(weaponId);
  // Restore the previous sample before evaluating a clip. Unkeyed bones must never drift.
  const joints=useMemo(()=>['head','eye_L','eye_R','jaw','chest','spine'].map(name=>{
    const bone=rig.scene.getObjectByName(name);
    return {bone,base:bone?.quaternion.clone()};
  }),[rig]);
  const hand = useMemo(() => rig.scene.getObjectByName('hand_R'), [rig]);

  useEffect(() => {
    active.current = null;
    currentMode.current = null;
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(rig.scene);
    };
  }, [mixer, rig]);

  useFrame((_, delta) => {
    for(let ancestor=rig.scene.parent;ancestor;ancestor=ancestor.parent){
      if(!ancestor.visible)return;
    }
    const state = animStateRef?.current;
    const targetMode = state?.mode ?? mode;
    const native = onFootClips[targetMode];
    if (targetMode !== currentMode.current || weaponId !== currentWeapon.current) {
      const clip = native
        ? naturalClip(asset,native)
        : getActionClip(asset, targetMode, weaponId === 'country_pistol' || weaponId === 'revolver',
          (state?.seatHeight ?? seatHeight) / (appearance?.heightScale ?? 1));
      if (clip) {
        const next = mixer.clipAction(clip);
        const previous = active.current;
        if (previous !== next || singleAction.has(targetMode)) {
          const oneShot = singleAction.has(targetMode);
          next.reset().setEffectiveWeight(1).setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity).play();
          next.clampWhenFinished = oneShot;
          if (!oneShot) next.time = phaseOffset % clip.duration;
          if (previous && previous !== next && animate) {
            const fade = oneShot ? 0.075 : 0.17;
            previous.fadeOut(fade);
            next.fadeIn(fade);
          } else if (previous && previous !== next) {
            previous.stop();
          }
          active.current = next;
          mixer.update(0);
        }
      }
      currentMode.current = targetMode;
      currentWeapon.current = weaponId;
    }
    if (!animate || !active.current) return;
    sampleTime.current += Math.min(delta, 0.05);
    const lod = state?.lod ?? lodTier;
    if (lod !== 'full' && sampleTime.current < (lod === 'mid' ? 0.075 : 0.15)) return;
    const dt = sampleTime.current;
    sampleTime.current = 0;
    const targetRate = native === 'walk'
      ? THREE.MathUtils.clamp((state?.speed || 1.4) / 1.55, 0.72, targetMode === 'sprint' || targetMode === 'run' ? 2.55 : 2.1)
      : 1;
    walkingRate.current = THREE.MathUtils.damp(walkingRate.current, targetRate, 9, dt);
    active.current.setEffectiveTimeScale(native === 'walk' ? walkingRate.current : 1);
    if (targetMode === 'swim') active.current.setEffectiveTimeScale((state?.speed ?? 1.75) > 2 ? 1.33 : 1);
    if (targetMode === 'run' || targetMode === 'sprint' || targetMode === 'flee') {
      active.current.setEffectiveTimeScale(THREE.MathUtils.clamp((state?.speed || 6.5) / (targetMode === 'run' ? 6 : 7.5), 0.85, 1.14));
    }
    for(const j of joints)if(j.bone&&j.base)j.bone.quaternion.copy(j.base);
    mixer.update(dt);
    for(const j of joints)if(j.bone&&j.base)j.base.copy(j.bone.quaternion);
    if(lod==='full'&&native){
      const [head,left,right,jaw,chest,spine]=joints;
      const t=mixer.time+phaseOffset, speaking=targetMode==='talk';
      const attentive=targetMode==='alert'||targetMode==='search';
      const gaze=(attentive?.33:speaking?.056:.14)*Math.sin(t*(attentive?2:1.19))*Math.sin(t*.53);
      const glance=.06*Math.tanh(6*Math.sin(t*.95))*Math.cos(t*.46);
      head.bone?.rotateY(gaze);
      head.bone?.rotateX(speaking?.069*Math.sin(t*5):attentive?-.065:.021*Math.sin(t*2.2));
      left.bone?.rotateY(gaze*.65+glance);right.bone?.rotateY(gaze*.65+glance);
      jaw.bone?.rotateX(speaking?.075*(1+Math.sin(t*17)*Math.cos(t*4)):targetMode==='alert'?.066:0);
      chest.bone?.rotateX(.014*Math.sin(t*2.45));
      if(native==='walk'){
        const stride=active.current.time*2*Math.PI/active.current.getClip().duration;
        chest.bone?.rotateY(.057*Math.sin(stride));
        spine.bone?.rotateZ(.033*Math.cos(stride));
        head.bone?.rotateZ(-.025*Math.cos(stride));
      }
    }
  });

  const width = appearance?.widthScale ?? 1;
  return (
    <group scale={[width, appearance?.heightScale ?? 1, width]}>
      {showContactShadow && <mesh geometry={getSharedUnitGeo('plane')} material={shadow}
        position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={0.88} />}
      <primitive object={rig.scene} rotation={[0, Math.PI, 0]} />
      <Headwear scene={rig.scene} appearance={appearance}/>
      {hand && weaponId && weaponId !== 'fists' && createPortal(
        <group position={[0, 0.075, 0]} rotation={[0, Math.PI, Math.PI]}>
          <HeldWeaponMesh id={weaponId} />
        </group>,
        hand,
      )}
    </group>
  );
}

export const CharacterMesh = memo(function CharacterMesh(props: CharacterMeshProps & { playerCharacter?: boolean }) {
  return <ImportedCharacter {...props} />;
});

function ImportedCharacter(props: CharacterMeshProps & { playerCharacter?: boolean }) {
  const characterAsset = chooseCharacterAsset(props, props.playerCharacter);
  const asset = useGameModel(characterAsset);
  if (asset) return <AnimatedCharacter {...props} characterAsset={characterAsset} asset={asset} />;
  return <ProceduralCharacter {...props} />;
}

export function chooseCharacterAsset(props: Pick<CharacterMeshProps, 'appearance' | 'outfitStyle'>,
  player = false): CharacterAsset {
  if (props.appearance?.gender === 'female' || props.outfitStyle === 'sari' || props.outfitStyle === 'salwar_kurta') return 'hiker';
  if (player) return 'walker';
  return props.appearance?.ageGroup === 'senior' || props.appearance?.headgear === 'cap' ||
    props.outfitStyle === 'uniform' ? 'elder' : 'crowd';
}

function HeldWeaponMesh({ id }: { id: WeaponId }) {
  const bank = getSharedHumanAssetBank();
  const steel = getSharedStandardMaterial({ color: '#303337', roughness: 0.44, metalness: 0.58 });
  const wood = getSharedStandardMaterial({ color: '#5d4230', roughness: 0.77 });
  if (id === 'iron_rod' || id === 'lathi') {
    return <mesh geometry={id === 'iron_rod' ? bank.ironRod : bank.lathi} material={id === 'iron_rod' ? steel : wood}
      position={[0, -0.07, -0.27]} rotation={[1.32, 0, 0]} />;
  }
  if (id === 'fists') return null;
  return <group position={[0, 0, -0.06]}>
    <mesh geometry={bank.pistolBody} material={steel} position={[0, 0.02, -0.08]} />
    <mesh geometry={bank.pistolGrip} material={wood} position={[0, -0.03, -0.01]} rotation={[0.28, 0, 0]} />
    {id === 'revolver' && <mesh geometry={bank.pistolBarrel} material={steel}
      position={[0, 0.026, -0.18]} rotation={[Math.PI * 0.5, 0, 0]} />}
  </group>;
}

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

function poseLimb(scene: THREE.Object3D, joints: readonly [THREE.Bone, THREE.Bone, THREE.Bone],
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

function getBiped(scene: THREE.Object3D) {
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

// Solve the arm swing once per imported clip, using the opposite ankle as
// a phase reference. NPCs share these baked tracks and keep their own clocks.
const relaxedClips=new WeakMap<THREE.AnimationClip,THREE.AnimationClip>();
function naturalClip(asset:GLTF,name:ClipName){
  const source=asset.animations.find(c=>c.name===name);
  if(!source||!(name==='walk'||name==='idle'))return source;
  const cached=relaxedClips.get(source);
  if(cached)return cached;
  const scene=clone(asset.scene),rig=getBiped(scene);
  const arms=[rig.leftArm,rig.rightArm] as const;
  if(![...arms.flat(),...rig.leftLeg,...rig.rightLeg].every(Boolean))return source;
  const mixer=new THREE.AnimationMixer(scene);
  mixer.clipAction(source).play();
  const times:number[]=[],keys=[[],[],[],[]] as number[][];
  const ankle=new THREE.Vector3();
  for(let i=0;i<=20;i++){
    const time=source.duration*i/20;
    times.push(time);
    mixer.setTime(i===20?0:time);
    scene.updateMatrixWorld(true);
    arms.forEach((arm,j)=>{
      const side=j===0?1:-1;
      const foot=j===0?rig.rightLeg[2]:rig.leftLeg[2];
      scene.worldToLocal(foot.getWorldPosition(ankle));
      const swing=name==='walk'?THREE.MathUtils.clamp(ankle.z*.67,-.25,.25):.016*Math.sin(i*Math.PI/10);
      poseLimb(scene,arm,rig.target.set(side*.242,.867+swing*swing*1.25,.055+swing),
        rig.pole.set(side*.3,1.12,-.41));
      for(let k=0;k<2;k++)keys[2*j+k].push(...arm[k].quaternion.toArray());
    });
  }
  mixer.stopAllAction();mixer.uncacheRoot(scene);
  const tracks=arms.flatMap((arm,j)=>arm.slice(0,2).map((bone,k)=>
    new THREE.QuaternionKeyframeTrack(bone.name+'.quaternion',times,keys[2*j+k])));
  const result=new THREE.AnimationClip(name,source.duration,[
    ...source.tracks.filter(track=>!tracks.some(replacement=>replacement.name===track.name)),...tracks
  ]);
  relaxedClips.set(source,result);
  return result;
}

type Point = [number, number, number];
type ActionPose = {
  time: number;
  hips: number;
  lean: number;
  left: Point;
  right: Point;
  feet?: [Point, Point];
  twist?: number;
  hipHeight?: number;
};

const guard: Omit<ActionPose, 'time'> = {
  hips: -0.055, lean: 0.08, left: [0.19, 1.34, 0.34], right: [-0.21, 1.28, 0.29],
  feet: [[0.16, 0.09, 0.14], [-0.17, 0.09, -0.12]],
};
const pistolGuard: Omit<ActionPose, 'time'> = {
  ...guard, left: [0.035, 1.29, 0.51], right: [-0.105, 1.33, 0.52],
};
const stillFeet: [Point, Point] = [[0.105, 0.09, 0.01], [-0.105, 0.09, 0.01]];
const guardLoop = [{ ...guard, time: 0 }, { ...guard, time: 1.2, hips: -0.065 }, { ...guard, time: 2.4 }];
const aimLoop = [{ ...pistolGuard, time: 0 }, { ...pistolGuard, time: 2.4 }];
const actionPoses: Partial<Record<CharacterAnimMode | 'recoil' | 'aim', ActionPose[]>> = {
  combat: guardLoop,
  arrest: aimLoop,
  aim: aimLoop,
  attack: [
    { ...guard, time: 0, right: [-0.26, 1.28, 0.18], twist: -0.16 },
    { ...guard, time: 0.11, hips: -0.075, right: [-0.17, 1.35, 0.63], twist: 0.19, lean: 0.23 },
    { ...guard, time: 0.20, right: [-0.02, 1.25, 0.53], twist: 0.24 },
    { ...guard, time: 0.34 },
  ],
  recoil: [
    { ...pistolGuard, time: 0 },
    { ...pistolGuard, time: 0.045, lean: -0.07, right: [-0.10, 1.45, 0.43], left: [0.028, 1.41, 0.42] },
    { ...pistolGuard, time: 0.2 },
  ],
  block: [
    { ...guard, time: 0, left: [0.075, 1.48, 0.29], right: [-0.078, 1.49, 0.26] },
    { ...guard, time: 1.6, left: [0.075, 1.48, 0.29], right: [-0.078, 1.49, 0.26] },
  ],
  jump: [
    { time: 0, hips: -0.11, lean: 0.18, left: [0.23, 0.93, -0.13], right: [-0.23, 0.93, -0.13] },
    { time: 0.14, hips: 0, lean: 0.09, left: [0.23, 1.50, 0.29], right: [-0.23, 1.40, 0.24],
      feet: [[0.14, 0.27, 0.18], [-0.13, 0.30, -0.12]] },
    { time: 0.33, hips: -0.05, lean: 0.17, left: [0.32, 1.43, 0.30], right: [-0.33, 1.36, 0.18],
      feet: [[0.13, 0.41, 0.28], [-0.15, 0.28, -0.10]] },
    { time: 0.60, hips: -0.07, lean: 0.15, left: [0.25, 1.05, 0.04], right: [-0.25, 1.04, 0.04] },
  ],
  dodge: [
    { ...guard, time: 0, lean: 0.18 },
    { ...guard, time: 0.13, hips: -0.32, lean: 0.65, left: [0.18, 1.0, 0.32], right: [-0.18, 1.0, 0.27],
      feet: [[0.16, 0.10, 0.29], [-0.20, 0.14, -0.15]] },
    { ...guard, time: 0.33 },
  ],
  cover: [
    { ...guard, time: 0, hips: -0.28, lean: 0.31, left: [0.19, 1.13, 0.32], right: [-0.17, 1.12, 0.36] },
    { ...guard, time: 1.3, hips: -0.30, lean: 0.33, left: [0.19, 1.12, 0.31], right: [-0.17, 1.12, 0.35] },
  ],
  surrender: [
    { time: 0, hips: -0.03, lean: 0.04, left: [0.35, 1.62, 0.12], right: [-0.35, 1.62, 0.12] },
    { time: 2, hips: -0.03, lean: 0.04, left: [0.35, 1.63, 0.12], right: [-0.35, 1.63, 0.12] },
  ],
};
const actionClips = new WeakMap<GLTF, Map<string, THREE.AnimationClip>>();

function getActionFrames(mode: CharacterAnimMode, firearm: boolean, height: number): ActionPose[] | undefined {
  if (mode === 'swim' || mode === 'tread') {
    const swim = mode === 'swim';
    return Array.from({length:17},(_,i):ActionPose=>{
      const a = i*Math.PI/8;
      const arm = (side:number):Point => {
        const phase = a + (side < 0 ? Math.PI : 0);
        return swim ? [side*(.29+.09*Math.sin(phase)),1.28+.36*Math.sin(phase),.26+.52*Math.cos(phase)]
          : [side*(.43+.15*Math.cos(a)),1.21+.07*Math.sin(a),.24+.16*Math.sin(a)];
      };
      const leg = (side:number):Point => swim ? [side*.13,.66+side*.15*Math.sin(2*a),-.78]
        : [side*.21,.24+.1*Math.cos(a),side*.23*Math.sin(a)];
      return {time:i*(swim?1.24:2.1)/16,hips:.045*Math.cos(a*2),lean:swim?.82:.1,
        twist:.21*Math.sin(a),left:arm(1),right:arm(-1),feet:[leg(1),leg(-1)]};
    });
  }
  const standing: ActionPose = { time: 0, hips: 0, lean: 0.025,
    left: [0.21, 0.96, 0.035], right: [-0.21, 0.96, 0.035] };
  if (mode === 'run' || mode === 'sprint' || mode === 'flee') {
    // Opposed arm drive, support, toe-off and flight. Use joint targets in
    // character space so each skeleton retains its measured limb lengths.
    const sprint = mode !== 'run';
    const period = sprint ? 0.54 : 0.64;
    const path: [number, number][] = [
      [0.10, 0.36], [0.085, -0.04], [0.14, -0.42], [0.34, -0.56],
      [0.48, -0.32], [0.38, 0.04], [0.30, 0.36], [0.18, 0.49],
    ];
    const foot = (side: number, i: number): Point => {
      const [y,z] = path[i % 8];
      return [side * 0.115, y, z * (sprint ? 1 : 0.85)];
    };
    return Array.from({length: 9}, (_, i): ActionPose => {
      const swing = Math.cos(i * Math.PI / 4);
      const bounce = Math.sin(i * Math.PI / 2);
      return { time: i * period / 8, hips: -0.055 - 0.042 * bounce,
        lean: (sprint ? 0.26 : 0.17) + 0.025 * bounce, twist: 0.16 * swing,
        left: [0.23, 1.09 - 0.145 * swing, 0.20 - 0.35 * swing],
        right: [-0.23, 1.09 + 0.145 * swing, 0.20 + 0.35 * swing],
        feet: [foot(1,i),foot(-1,i+4)] };
    });
  }
  if (mode === 'sit' || mode === 'sit_down' || mode === 'stand_up') {
    const resting: ActionPose = {
      time: 0, hips: 0, hipHeight: height + 0.095, lean: 0.08,
      left: [0.15, height + 0.13, 0.33], right: [-0.15, height + 0.13, 0.33],
      feet: [[0.15, 0.09, 0.38], [-0.15, 0.09, 0.38]],
    };
    if (mode === 'sit_down') return [standing, { ...resting, time: 0.34 }];
    if (mode === 'stand_up') return [resting, { ...standing, time: 0.34 }];
    return [resting, { ...resting, time: 1.4, lean: 0.10 }, { ...resting, time: 2.8 }];
  }
  const jump = actionPoses.jump!;
  if (mode === 'jump_takeoff') return [jump[0], { ...jump[1], time: 0.12 }];
  if (mode === 'jump_airborne') return [{ ...jump[1], time: 0 }, { ...jump[2], time: 0.24 }, { ...jump[2], time: 0.5 }];
  if (mode === 'jump_land') return [{ ...jump[3], time: 0 }, { ...standing, time: 0.22 }];
  if (mode === 'hit_react') return [{ ...guard, time: 0, lean: -0.22, twist: 0.15 }, { ...guard, time: 0.24 }];
  if (mode === 'knockdown' || mode === 'recover') {
    const down: ActionPose = { ...guard, time: 0, lean: -1.49, hipHeight: 0.145,
      left: [0.44,0.11,-0.46], right: [-0.38,0.14,-0.57],
      feet: [[0.17,0.1,0.82],[-0.24,0.1,0.62]] };
    const seated: ActionPose = { ...guard, time: 0.21, lean: -0.51, hipHeight: 0.22,
      left: [0.34,0.12,-0.22], right: [-0.29,0.21,-0.31],
      feet: [[0.16,0.09,0.66],[-0.16,0.09,0.41]] };
    const crouch: ActionPose = { ...guard, time: 0.43, lean: 0.54, hipHeight: 0.5,
      left: [0.22,0.65,0.41], right: [-0.23,0.48,0.28],
      feet: [[0.16,0.09,0.28],[-0.16,0.09,-0.13]] };
    return mode === 'recover' ? [down, seated, crouch, { ...standing, time: 0.67 }] : [
      { ...guard, time: 0, lean: -0.2 },
      { ...guard, time: 0.15, lean: -0.55, hipHeight: 0.64,
        left: [0.46,1.05,0.15], right: [-0.48,1.13,0.08],
        feet: [[0.16,0.2,0.29],[-0.14,0.1,0.17]] },
      { ...seated, time: 0.31, lean: -0.94 },
      { ...down, time: 0.46, lean: -1.55 }, { ...down, time: 0.62 }];
  }
  if (mode === 'mount' || mode === 'dismount') return [
    { ...standing, left: [0.24, 1.12, 0.25], right: [-0.26, 1.19, 0.22], lean: 0.19,
      feet: [[0.20, 0.37, 0.04], [-0.13, 0.09, 0.02]] },
    { ...standing, time: 0.29 },
  ];
  const action = firearm && mode === 'attack' ? 'recoil' : firearm && mode === 'combat' ? 'aim' : mode;
  return actionPoses[action];
}

function getActionClip(asset: GLTF, mode: CharacterAnimMode, firearm: boolean, seatHeight: number): THREE.AnimationClip | undefined {
  const height = Math.round(seatHeight * 100) / 100;
  const seated = mode === 'sit' || mode === 'sit_down' || mode === 'stand_up';
  const name = `${mode}:${firearm ? 'firearm' : 'standard'}${seated ? `:${height}` : ''}`;
  const ready = actionClips.get(asset)?.get(name);
  if (ready) return ready;
  const keys = getActionFrames(mode, firearm, height);
  if (!keys) return asset.animations.find((clip) => clip.name === 'idle');
  let clips = actionClips.get(asset);
  if (!clips) {
    clips = new Map();
    actionClips.set(asset, clips);
  }


  const scene = clone(asset.scene);
  const pose = getBiped(scene);
  const baseHeight = pose.hips.position.y;
  const times = keys.map((key) => key.time);
  const hips: number[] = [];
  const rotations = pose.rest.map((): number[] => []);
  for (const key of keys) {
    for (const { bone, rotation } of pose.rest) bone.quaternion.copy(rotation);
    pose.hips.position.set(0, key.hipHeight ?? baseHeight + key.hips, 0);
    pose.spine.rotateX(key.lean);
    pose.spine.rotateY(key.twist ?? 0);
    pose.head.rotateX(THREE.MathUtils.clamp(-key.lean * 0.6, -0.32, 0.35));
    scene.updateWorldMatrix(true, true);

    const running=mode==='run'||mode==='sprint'||mode==='flee';
    poseLimb(scene, pose.leftArm, pose.target.set(...key.left), pose.pole.set(running?.29:.52, 1.02, running?-.32:.02));
    poseLimb(scene, pose.rightArm, pose.target.set(...key.right), pose.pole.set(running?-.29:-.52, 1.02, running?-.32:.02));
    const [leftFoot, rightFoot] = key.feet ?? stillFeet;
    poseLimb(scene, pose.leftLeg, pose.target.set(...leftFoot), pose.pole.set(0.18, 0.64, 0.35));
    poseLimb(scene, pose.rightLeg, pose.target.set(...rightFoot), pose.pole.set(-0.18, 0.64, 0.35));
    hips.push(...pose.hips.position.toArray());
    pose.rest.forEach(({ bone }, i) => rotations[i].push(...bone.quaternion.toArray()));
  }
  const tracks = pose.rest.map(({ bone }, i): THREE.KeyframeTrack =>
    new THREE.QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, rotations[i]));
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, hips, THREE.InterpolateSmooth));
  const clip = new THREE.AnimationClip(name, -1, tracks).optimize();
  clips.set(name, clip);
  return clip;
}

type DriverMotion = { speed: number; steer: number };
type DriverPose = { category: VehicleCategory; motion: () => DriverMotion; traffic?: boolean };

function SeatedCharacter({ asset, shirtColor, shadowsEnabled, appearance, animate = true, phaseOffset = 0,
  driver }: Pick<ModelProps, 'shirtColor' | 'shadowsEnabled' | 'appearance' | 'animate' | 'phaseOffset'> & {
  asset: GLTF;
  driver?: DriverPose;
}) {
  const rig = useCharacterRig(asset, shirtColor, shadowsEnabled);
  const pose = useMemo(() => getBiped(rig.scene), [rig]);
  const layout = driver && VEHICLE_MODELS[driver.category];
  const control = useMemo(() => new THREE.Vector3(...(layout?.control ?? [0, 0, 0])), [layout]);
  const pivot = useMemo(() => new THREE.Vector3(...(layout?.steeringPivot ?? [0, 0, 0])), [layout]);
  const steeringAxis = useMemo(() => new THREE.Vector3(0, Math.cos(layout?.steeringRake ?? 0),
    -Math.sin(layout?.steeringRake ?? 0)), [layout]);
  const dimensions = useMemo(() => new THREE.Vector3(...(layout?.scale ?? [1, 1, 1])), [layout]);
  const footOnGround = useRef(0);
  const lean = useRef(0);
  const stepClock = useRef(0);
  const firstFrame = useRef(true);

  useFrame(({ clock }, delta) => {
    const hidden = rig.scene.parent?.visible === false || rig.scene.parent?.parent?.visible === false;
    if (hidden || (!animate && !firstFrame.current)) return;
    stepClock.current += delta;
    if (driver?.traffic && !firstFrame.current && stepClock.current < 0.125) return;
    const dt = Math.min(stepClock.current, 0.13);
    stepClock.current = 0;
    firstFrame.current = false;
    const time = clock.elapsedTime;
    const motion = driver?.motion();
    const steering = motion?.steer ?? 0;
    const speed = Math.abs(motion?.speed ?? 0);
    footOnGround.current = THREE.MathUtils.damp(footOnGround.current, layout?.straddle && speed < 0.8 ? 1 : 0, 9, dt);
    lean.current = THREE.MathUtils.damp(lean.current, layout?.straddle ? Math.min(speed / 16, 1) * 0.12 : 0, 5, dt);
    for (const { bone, rotation } of pose.rest) bone.quaternion.copy(rotation);
    if (layout) {
      pose.hips.position.set(...layout.saddle).multiply(dimensions);
      pose.hips.position.x -= 0.018 * footOnGround.current;
    } else {
      pose.hips.position.set(0, 0.55 / (appearance?.heightScale ?? 1), 0);
    }
    pose.spine.rotateX((layout?.straddle ? 0.18 : 0.07) + lean.current + Math.sin(time * 2.5) * 0.014);
    pose.head.rotateX(-lean.current);
    pose.head.rotateY(layout ? steering * 0.14 + Math.sin(time * 0.85 + phaseOffset) * 0.035
      : Math.sin(time * 0.64 + phaseOffset) * 0.18);
    rig.scene.updateWorldMatrix(true, true);

    for (const side of [1, -1] as const) {
      if (layout) {
        pose.target.set(side * layout.controlWidth, 0, 0);
        if (layout.steeringPivot) {
          pose.target.add(control).sub(pivot).applyAxisAngle(steeringAxis, steering * VEHICLE_STEERING_LIMIT).add(pivot);
        } else {
          pose.target.applyAxisAngle(forwardAxis, -steering * 1.08).add(control);
        }
        pose.target.multiply(dimensions);
        pose.pole.set(pose.hips.position.x + side * 0.55, pose.hips.position.y + 0.12, pose.hips.position.z - 0.18);
      } else {
        pose.target.set(side * 0.15, 0.55, 0.35);
        pose.pole.set(side * 0.46, 0.68, 0);
      }
      poseLimb(rig.scene, side === 1 ? pose.leftArm : pose.rightArm, pose.target, pose.pole);

      if (layout) {
        const planted = side === 1 ? footOnGround.current : 0;
        pose.target.set(...layout.pedals).multiply(dimensions);
        pose.target.x += side * (layout.pedalWidth + 0.13 * planted);
        pose.target.y = THREE.MathUtils.lerp(pose.target.y, 0.09, planted);
        pose.target.z -= 0.28 * planted;
        pose.pole.set(pose.hips.position.x + side * (layout.straddle ? 0.43 : 0.16), pose.hips.position.y, pose.target.z + 0.32);
      } else {
        pose.target.set(side * 0.15, 0.09, 0.39);
        pose.pole.set(side * 0.19, 0.53, 0.59);
      }
      poseLimb(rig.scene, side === 1 ? pose.leftLeg : pose.rightLeg, pose.target, pose.pole);
    }
  });

  const width = appearance?.widthScale ?? 1;
  return <><Headwear scene={rig.scene} appearance={appearance}/><primitive object={rig.scene} rotation={[0, Math.PI, 0]}
    scale={[width, appearance?.heightScale ?? 1, width]} /></>;
}

const forwardAxis = new THREE.Vector3(0, 0, 1);
const playerDriveMotion = () => ({ speed: liveWorld.bikeSpeed, steer: liveWorld.bikeSteer });

export function VehicleDriver({ category, shirtColor, shadowsEnabled, characterAsset = 'walker', motion = playerDriveMotion,
  traffic = false }: {
  category: VehicleCategory;
  shirtColor: string;
  shadowsEnabled?: boolean;
  characterAsset?: CharacterAsset;
  motion?: DriverPose['motion'];
  traffic?: boolean;
}) {
  const rider = useGameModel(characterAsset);
  if (!rider) return null;
  return <SeatedCharacter asset={rider} shirtColor={shirtColor} shadowsEnabled={shadowsEnabled}
    driver={{ category, motion, traffic }} />;
}
