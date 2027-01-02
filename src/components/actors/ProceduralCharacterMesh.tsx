import {complexion,portrait,portraitFinish,belowJaw} from '../../systems/portrait';
import {faceIndex,skinBody} from '../../systems/castGeometry';
import { memo, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  applyUnifiedSkinSSS,
  getSharedContactShadowMaterial,
} from '../../engine/materialRegistry';
import {
  createPoseBuffer,
  resolveTargetPose,
  type CharacterAnimMode,
} from '../../systems/characterPose';
import { solveVehicleDriverIk } from '../../systems/vehicleIk';
import {
  BONE_INDEX,
  createHumanRigSkeleton,
  getLowerGarmentLookupKey,
  getSharedHumanAssetBank,
  resolveAppearanceTraits,
  type ModelLod,
} from '../../systems/humanModelBuilder';
import {
  getGarmentTextileMaps,
  getHairTextureMaps,
  getHumanEyeTexture,
  getHumanSkinMaps,
  getLeatherFootwearMaps,
  getSharedHumanMaterial,
  type GarmentTextileKind,
} from '../../systems/humanTextures';
import type { NpcAppearance, OutfitStyle, VehicleCategory, WeaponId } from '../../types/game';

export type { CharacterAnimMode };
export type CharacterAnimLod = 'full' | 'mid' | 'static' | 'driver_low';

export interface CharacterAnimState {
  mode: CharacterAnimMode;
  lod: CharacterAnimLod;
  speed?: number;
  seatHeight?: number;
  steerAngle?: number;
  vehicleCategory?: VehicleCategory;
  vehicleAccel?: number;
  vehicleLean?: number;
}

export interface CharacterMeshProps {
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  accentColor?: string;
  outfitStyle?: OutfitStyle;
  appearance?: NpcAppearance;
  weaponId?: WeaponId;
  mode?: CharacterAnimMode;
  seatHeight?: number;
  steerAngle?: number;
  lodTier?: CharacterAnimLod;
  shadowsEnabled?: boolean;
  showContactShadow?: boolean;
  phaseOffset?: number;
  animate?: boolean;
  animStateRef?: MutableRefObject<CharacterAnimState>;
}

const IDENTITY_BIND_MATRIX = new THREE.Matrix4();

function resolveTextileKind(style: OutfitStyle): GarmentTextileKind {
  switch (style) {
    case 'uniform':
      return 'uniform';
    case 'sari':
      return 'sari';
    case 'jacket':
      return 'jacket_weave';
    case 'vest':
      return 'vest_linen';
    case 'kurta':
    case 'salwar_kurta':
    case 'shirt':
    default:
      return 'cotton';
  }
}

function toModelLod(lod: CharacterAnimLod): ModelLod {
  if (lod === 'full') return 'high';
  if (lod === 'mid') return 'mid';
  return 'low';
}

/**
 * Reusable continuous anatomically sculpted SkinnedMesh human rig with 16-bone skeleton
 * matching vehicleIk.ts 1:1, procedural skin/eye/fabric PBR textures, male & female variants,
 * natural eyelid blink, and 3-tier LOD across player, open-world NPCs, interiors & all vehicles.
 */
export const CharacterMesh = memo(function CharacterMesh({
  shirtColor,
  pantsColor,
  skinColor,
  hairColor,
  accentColor = '#d9a441',
  outfitStyle = 'shirt',
  appearance,
  weaponId,
  mode = 'idle',
  seatHeight = 0.44,
  steerAngle = 0,
  lodTier = 'full',
  shadowsEnabled = true,
  showContactShadow = true,
  phaseOffset = 0,
  animate = true,
  animStateRef,
}: CharacterMeshProps) {
  const bank = useMemo(() => getSharedHumanAssetBank(), []);
  const targetPose = useMemo(() => createPoseBuffer(), []);
  const timeRef = useRef(phaseOffset);
  const frameCounterRef = useRef(Math.floor(phaseOffset * 7) % 6);
  const settledStaticRef = useRef(false);

  const faceRef=useRef<THREE.Mesh>(null);
  const lEyelidRef = useRef<THREE.Mesh>(null);
  const rEyelidRef = useRef<THREE.Mesh>(null);
  const headAttachRef = useRef<THREE.Group>(null);
  const handRAttachRef = useRef<THREE.Group>(null);
  const skinnedGroupRef = useRef<THREE.Group>(null);

  const hScale = appearance?.heightScale ?? 1.0;
  const wScale = appearance?.widthScale ?? 1.0;
  const headgear = appearance?.headgear ?? 'none';
  const facialHair = appearance?.facialHair ?? 'none';
  const hasGlasses = appearance?.hasGlasses ?? false;
  const scarfColor = appearance?.scarfColor ?? accentColor;

  const { gender, hairStyle, footwear } = useMemo(
    () => resolveAppearanceTraits(outfitStyle, appearance),
    [outfitStyle, appearance],
  );

  const effectiveLod: CharacterAnimLod = animStateRef?.current?.lod ?? lodTier;
  const modelLod = toModelLod(effectiveLod);

  // Shared PBR Materials with procedural UV atlases (zero per-actor texture duplication)
  const mats = useMemo(() => {
    const skinMaps = getHumanSkinMaps();
    const hairMaps = getHairTextureMaps();
    const eyeTex = getHumanEyeTexture();
    const leatherMaps = getLeatherFootwearMaps();
    const upperTextile = getGarmentTextileMaps(resolveTextileKind(outfitStyle));
    const lowerTextile = getGarmentTextileMaps(
      outfitStyle === 'sari'
        ? 'sari'
        : outfitStyle === 'uniform'
          ? 'uniform'
          : outfitStyle === 'shirt' || outfitStyle === 'jacket'
            ? 'denim'
            : 'cotton',
    );
    const drapeTextile = getGarmentTextileMaps(outfitStyle === 'sari' ? 'sari' : 'cotton');

    const skinMat = getSharedHumanMaterial(`skin_v2|${skinColor}`, () => {
      const m = new THREE.MeshStandardMaterial({
        color: skinColor,
        map: skinMaps.map,
        normalMap: skinMaps.normalMap,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughnessMap: skinMaps.roughnessMap,
        roughness: 0.72,
        metalness: 0.0,
      });
      applyUnifiedSkinSSS(m, 0.22);
      return m;
    });

    const shirtMat = getSharedHumanMaterial(
      `upper_v2|${outfitStyle}|${shirtColor}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: shirtColor,
          map: upperTextile.map,
          normalMap: upperTextile.normalMap,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughnessMap: upperTextile.roughnessMap,
          roughness: outfitStyle === 'jacket' ? 0.62 : outfitStyle === 'sari' ? 0.68 : 0.86,
          metalness: outfitStyle === 'jacket' ? 0.06 : 0.01,
          side: outfitStyle === 'kurta' || outfitStyle === 'salwar_kurta' ? THREE.DoubleSide : THREE.FrontSide,
        }),
    );

    const pantsMat = getSharedHumanMaterial(
      `lower_v2|${outfitStyle}|${outfitStyle === 'sari' ? shirtColor : pantsColor}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: outfitStyle === 'sari' ? shirtColor : pantsColor,
          map: lowerTextile.map,
          normalMap: lowerTextile.normalMap,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughnessMap: lowerTextile.roughnessMap,
          roughness: outfitStyle === 'sari' ? 0.68 : 0.88,
          metalness: 0.01,
          side: outfitStyle === 'sari' ? THREE.DoubleSide : THREE.FrontSide,
        }),
    );

    const accentMat = getSharedHumanMaterial(
      `drape_v2|${outfitStyle}|${scarfColor}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: scarfColor,
          map: drapeTextile.map,
          normalMap: drapeTextile.normalMap,
          normalScale: new THREE.Vector2(0.4, 0.4),
          roughnessMap: drapeTextile.roughnessMap,
          roughness: outfitStyle === 'sari' ? 0.62 : 0.82,
          metalness: outfitStyle === 'sari' ? 0.08 : 0.02,
          side: THREE.DoubleSide,
        }),
    );

    const hairMat = getSharedHumanMaterial(
      `hair_v2|${hairColor}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: hairColor,
          map: hairMaps.map,
          normalMap: hairMaps.normalMap,
          normalScale: new THREE.Vector2(0.6, 0.6),
          roughnessMap: hairMaps.roughnessMap,
          roughness: 0.82,
          metalness: 0.02,
        }),
    );

    const shoeColor = footwear === 'sandals' ? '#4a3222' : '#1e1b18';
    const shoeMat = getSharedHumanMaterial(
      `shoe_v2|${footwear}|${shoeColor}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: shoeColor,
          map: leatherMaps.map,
          normalMap: leatherMaps.normalMap,
          normalScale: new THREE.Vector2(0.5, 0.5),
          roughnessMap: leatherMaps.roughnessMap,
          roughness: footwear === 'boots' ? 0.56 : 0.72,
          metalness: 0.05,
        }),
    );

    const eyeMat = getSharedHumanMaterial('eye_iris_v2', () => {
      return new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: eyeTex,
        roughness: 0.14,
        metalness: 0.02,
      });
    });

    const beltMat = getSharedHumanMaterial('belt_v2', () => {
      return new THREE.MeshStandardMaterial({
        color: '#2a1f18',
        normalMap: leatherMaps.normalMap,
        roughness: 0.52,
        metalness: 0.18,
      });
    });

    const metalMat = getSharedHumanMaterial('metal_v2', () => {
      return new THREE.MeshStandardMaterial({ color: '#5c646b', roughness: 0.36, metalness: 0.78 });
    });

    const helmetMat = getSharedHumanMaterial('helmet_v2', () => {
      return new THREE.MeshStandardMaterial({ color: '#23282f', roughness: 0.3, metalness: 0.22 });
    });

    const visorMat = getSharedHumanMaterial('visor_v2', () => {
      return new THREE.MeshStandardMaterial({
        color: '#18222c',
        roughness: 0.1,
        metalness: 0.4,
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
      });
    });

    const capMat = getSharedHumanMaterial(
      `cap_v2|${outfitStyle === 'uniform' ? pantsColor : accentColor}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: outfitStyle === 'uniform' ? pantsColor : accentColor,
          roughness: 0.84,
          metalness: 0.02,
        }),
    );

    return {
      skinMat,
      shirtMat,
      pantsMat,
      accentMat,
      hairMat,
      shoeMat,
      eyeMat,
      beltMat,
      metalMat,
      helmetMat,
      visorMat,
      capMat,
      shadowMat: getSharedContactShadowMaterial(0.32),
    };
  }, [skinColor, shirtColor, pantsColor, hairColor, scarfColor, accentColor, outfitStyle, footwear]);

  // Per-instance 16-bone skeleton + bound SkinnedMeshes (sharing immutable BufferGeometries)
  const newFace=gender==='female'&&modelLod!=='low';
  const profile=faceIndex(appearance,skinColor);
  const bodyFinish=useMemo(()=>newFace?getSharedHumanMaterial('portraitSkin'+profile,()=>new THREE.MeshStandardMaterial({color:new THREE.Color(complexion(true,profile)).multiplyScalar(.56),roughness:.75})):mats.skinMat,[newFace,profile,mats]);
  const elapsed=useRef(0);
  const rigBundle = useMemo(() => {
    const rig = createHumanRigSkeleton();
    const bindSkinned = (geo: THREE.BufferGeometry, mat: THREE.Material, castShadow: boolean) => {
      const sm = new THREE.SkinnedMesh(geo, mat);
      sm.castShadow = castShadow;
      sm.receiveShadow = true;
      sm.frustumCulled = false;
      sm.bind(rig.skeleton, IDENTITY_BIND_MATRIX);
      return sm;
    };

    const canCast = shadowsEnabled && modelLod !== 'low';
    const meshes: THREE.SkinnedMesh[] = [
      bindSkinned(newFace?belowJaw(skinBody(bank,gender,modelLod,profile)):skinBody(bank,gender,modelLod,profile),bodyFinish,canCast),
      bindSkinned(
        bank.lowerGarment.get(getLowerGarmentLookupKey(outfitStyle, gender, modelLod))!,
        mats.pantsMat,
        canCast,
      ),
      bindSkinned(
        bank.upperGarment.get(`${outfitStyle}|${gender}|${modelLod}`)!,
        mats.shirtMat,
        canCast,
      ),
      bindSkinned(bank.footwear.get(`${footwear}|${gender}|${modelLod}`)!, mats.shoeMat, canCast),
    ];

    if (outfitStyle === 'sari') {
      meshes.push(
        bindSkinned(bank.accentDrape.get(`sari_pallu|${gender}|${modelLod}`)!, mats.accentMat, canCast),
      );
    } else if (outfitStyle === 'salwar_kurta') {
      meshes.push(
        bindSkinned(bank.accentDrape.get(`dupatta|${gender}|${modelLod}`)!, mats.accentMat, canCast),
      );
    } else if (headgear === 'gamcha') {
      meshes.push(
        bindSkinned(bank.accentDrape.get(`gamcha|${gender}|${modelLod}`)!, mats.accentMat, canCast),
      );
    } else if (outfitStyle === 'uniform') {
      meshes.push(
        bindSkinned(bank.accentDrape.get(`uniform_gear|${gender}|${modelLod}`)!, mats.beltMat, false),
      );
    }

    // Build unified Group holding rootBone + bound SkinnedMeshes
    const container = new THREE.Group();
    container.add(rig.rootBone);
    for (let i = 0; i < meshes.length; i++) {
      container.add(meshes[i]);
    }
    return { rig, container };
  }, [bank, gender, modelLod, outfitStyle, footwear, headgear, mats, shadowsEnabled,profile,bodyFinish]);

  // Attach skinned container, head detail group, and weapon group cleanly onto bones
  useEffect(() => {
    const holder = skinnedGroupRef.current;
    const headAttach = headAttachRef.current;
    const handRAttach = handRAttachRef.current;
    if (!holder) return;

    holder.add(rigBundle.container);
    if (headAttach) rigBundle.rig.bones[BONE_INDEX.HEAD].add(headAttach);
    if (handRAttach) rigBundle.rig.bones[BONE_INDEX.HAND_R].add(handRAttach);

    // Initialize pose immediately so first frame renders exact seated/standing posture
    const st = animStateRef?.current;
    if (st?.vehicleCategory) {
      solveVehicleDriverIk(
        targetPose,
        st.vehicleCategory,
        st.steerAngle ?? steerAngle,
        st.speed ?? 0,
        st.vehicleAccel ?? 0,
        st.vehicleLean ?? 0,
      );
    } else {
      resolveTargetPose(targetPose, st?.mode ?? mode, timeRef.current, st?.speed ?? 0, st?.seatHeight ?? seatHeight, st?.steerAngle ?? steerAngle);
    }
    applyPoseToBones(rigBundle.rig.bones, targetPose, 1.0, 1.0, Boolean(st?.vehicleCategory));
    settledStaticRef.current = false;

    return () => {
      holder.remove(rigBundle.container);
      if (headAttach) rigBundle.rig.bones[BONE_INDEX.HEAD].remove(headAttach);
      if (handRAttach) rigBundle.rig.bones[BONE_INDEX.HAND_R].remove(handRAttach);
      rigBundle.rig.skeleton.dispose();
    };
  }, [rigBundle, animStateRef, mode, seatHeight, steerAngle, targetPose]);

  useFrame((_, rawDelta) => {
    const bones = rigBundle.rig.bones;
    const st = animStateRef?.current;
    if (!animate) return;
    for(let o:THREE.Object3D|null=skinnedGroupRef.current;o;o=o.parent)if(!o.visible)return;
    elapsed.current+=Math.min(rawDelta,.1);

    if (st?.lod === 'static' && settledStaticRef.current) {
      frameCounterRef.current = (frameCounterRef.current + 1) % 6;
      if (frameCounterRef.current !== 0) return;
    } else if (st?.lod === 'mid') {
      frameCounterRef.current = (frameCounterRef.current + 1) % 2;
      if (frameCounterRef.current !== 0) return;
    }

    const dt = Math.min(elapsed.current,.35);
    elapsed.current=0;
    const curMode = st ? st.mode : mode;
    const curSpeed = st?.speed ?? 0;
    const curSeatH = st?.seatHeight ?? seatHeight;
    const curSteer = st?.steerAngle ?? steerAngle;

    timeRef.current += dt;

    if (st?.vehicleCategory) {
      solveVehicleDriverIk(
        targetPose,
        st.vehicleCategory,
        curSteer,
        curSpeed,
        st.vehicleAccel ?? 0,
        st.vehicleLean ?? 0,
      );
    } else {
      resolveTargetPose(targetPose, curMode, timeRef.current, curSpeed, curSeatH, curSteer);
    }

    const lambda = st?.lod === 'mid' ? targetPose.blendRate * 0.78 : targetPose.blendRate;
    const effectiveDt = Math.min(dt,.16);
    applyPoseToBones(bones, targetPose, lambda, effectiveDt, false);

    if (st?.lod === 'static') settledStaticRef.current = true;

    if(faceRef.current?.morphTargetInfluences){
      const cycle=(timeRef.current+phaseOffset*.37)%4.35;
      faceRef.current.morphTargetInfluences[0]=cycle<.16?Math.sin(cycle*Math.PI/.16):0;
    }
    // Natural involuntary eyelid blink (~every 4.2s staggered per actor, high LOD only)
    if (modelLod === 'high' && lEyelidRef.current && rEyelidRef.current) {
      const cycle = (timeRef.current + phaseOffset * 0.37) % 4.35;
      const blink = cycle < 0.14 ? Math.sin((cycle / 0.14) * Math.PI) : 0;
      const lidRotX = 0.82 - blink * 1.88;
      lEyelidRef.current.rotation.x = lidRotX;
      rEyelidRef.current.rotation.x = lidRotX;
    }
  });

  const hairGeo = bank.hair.get(`${hairStyle}|${gender}`) ?? bank.hair.get('short_crop|male')!;
  const eyeX = gender === 'female' ? 0.032 : 0.034;

  return (
    <group scale={[wScale, hScale, wScale]}>
      {showContactShadow && (
        <mesh
          geometry={bank.shadowDisc}
          material={mats.shadowMat}
          position={[0, 0.015, 0]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        />
      )}

      {/* Holds rootBone + bound continuous SkinnedMeshes */}
      <group ref={skinnedGroupRef} />

      {/* Head attachments automatically parented to Head bone */}
      <group ref={headAttachRef}>
        {newFace && <mesh ref={faceRef} args={[portrait(true,profile,modelLod!=='high','none',hairStyle==='female_braid'),portraitFinish]} dispose={null} position={[0,-.013,0]} rotation-y={Math.PI} />}
        {!newFace && <>
        {modelLod !== 'low' && (
          <>
            {/* Inset eyeballs nested inside sculpted orbital cavities */}
            <mesh
              geometry={bank.eyeball}
              material={mats.eyeMat}
              position={[-eyeX, 0.019, -0.094]}
              rotation={[0, Math.PI * 0.5, 0]}
            />
            <mesh
              geometry={bank.eyeball}
              material={mats.eyeMat}
              position={[eyeX, 0.019, -0.094]}
              rotation={[0, Math.PI * 0.5, 0]}
            />
            {/* Animated blinking upper eyelids */}
            {modelLod === 'high' && (
              <>
                <mesh
                  ref={lEyelidRef}
                  geometry={bank.eyelid}
                  material={mats.skinMat}
                  position={[-eyeX, 0.019, -0.094]}
                  rotation={[0.82, 0, 0]}
                />
                <mesh
                  ref={rEyelidRef}
                  geometry={bank.eyelid}
                  material={mats.skinMat}
                  position={[eyeX, 0.019, -0.094]}
                  rotation={[0.82, 0, 0]}
                />
              </>
            )}
            {/* Eyebrows */}
            <mesh
              geometry={bank.eyebrow}
              material={mats.hairMat}
              position={[-eyeX, 0.037, -0.099]}
              rotation={[0, 0.16, -0.06]}
            />
            <mesh
              geometry={bank.eyebrow}
              material={mats.hairMat}
              position={[eyeX, 0.037, -0.099]}
              rotation={[0, -0.16, 0.06]}
            />
          </>
        )}

        {/* Facial Hair & Spectacles */}
        {modelLod !== 'low' && facialHair === 'mustache' && (
          <mesh
            geometry={bank.mustache}
            material={mats.hairMat}
            position={[0, -0.036, -0.104]}
            rotation={[Math.PI * 0.85, 0, 0]}
          />
        )}
        {modelLod !== 'low' && facialHair === 'beard' && (
          <>
            <mesh
              geometry={bank.mustache}
              material={mats.hairMat}
              position={[0, -0.036, -0.104]}
              rotation={[Math.PI * 0.85, 0, 0]}
            />
            <mesh
              geometry={bank.beard}
              material={mats.hairMat}
              position={[0, -0.025, -0.026]}
              rotation={[0, Math.PI * 0.5, 0]}
            />
          </>
        )}
        </>}
        {modelLod !== 'low' && hasGlasses && (
          <group position={[0, newFace?-.013:.02, -0.11]}>
            <mesh geometry={bank.glassesBridge} material={mats.metalMat} />
            <mesh
              geometry={bank.glassesLens}
              material={mats.metalMat}
              position={[-eyeX, 0, 0]}
              scale={[1,.76,1]}
            />
            <mesh
              geometry={bank.glassesLens}
              material={mats.metalMat}
              position={[eyeX, 0, 0]}
              scale={[1,.76,1]}
            />
          </group>
        )}

        {/* Sculpted Hair & Authentic Headgear */}
        {headgear === 'helmet' ? (
          <group>
            <mesh
              geometry={bank.helmetShell}
              material={mats.helmetMat}
              position={[0, 0.014, 0.004]}
              castShadow={shadowsEnabled && modelLod !== 'low'}
            />
            <mesh
              geometry={bank.helmetVisor}
              material={mats.visorMat}
              position={[0, 0.004, -0.004]}
              rotation={[0, Math.PI, 0]}
            />
          </group>
        ) : headgear === 'turban' ? (
          <group position={[0, 0.048, 0.006]} rotation={[0.14, 0, 0]}>
            <mesh geometry={bank.turbanMain} material={mats.accentMat} rotation={[Math.PI * 0.5, 0, 0]} />
            <mesh geometry={bank.turbanTop} material={mats.accentMat} position={[0, 0.022, 0]} scale={[1, 0.72, 1.04]} />
          </group>
        ) : headgear === 'cap' ? (
          <group>
            <mesh visible={!newFace} geometry={hairGeo} material={mats.hairMat} />
            <mesh geometry={bank.capCrown} material={mats.capMat} position={[0, 0.088, 0.004]} />
            <mesh
              geometry={bank.capBrim}
              material={mats.shoeMat}
              position={[0, 0.056, -0.04]}
              rotation={[0.12, Math.PI, 0]}
            />
          </group>
        ) : (
          <mesh visible={!newFace} geometry={hairGeo} material={mats.hairMat} castShadow={shadowsEnabled && modelLod === 'high'} />
        )}
      </group>

      {/* Weapon attachments automatically parented to HandR bone (origin = palm center) */}
      <group ref={handRAttachRef}>
        {weaponId === 'iron_rod' && (
          <mesh geometry={bank.ironRod} material={mats.metalMat} position={[0, -0.068, -0.22]} rotation={[Math.PI * 0.42, 0, 0]} />
        )}
        {weaponId === 'lathi' && (
          <mesh geometry={bank.lathi} material={mats.beltMat} position={[0, -0.088, -0.28]} rotation={[Math.PI * 0.42, 0, 0]} />
        )}
        {(weaponId === 'country_pistol' || weaponId === 'revolver') && (
          <group position={[0, 0.002, -0.06]}>
            <mesh geometry={bank.pistolBody} material={mats.metalMat} position={[0, 0.02, -0.08]} />
            <mesh geometry={bank.pistolGrip} material={mats.beltMat} position={[0, -0.03, -0.01]} rotation={[0.28, 0, 0]} />
            {weaponId === 'revolver' && (
              <mesh geometry={bank.pistolBarrel} material={mats.metalMat} position={[0, 0.026, -0.18]} rotation={[Math.PI * 0.5, 0, 0]} />
            )}
          </group>
        )}
      </group>
    </group>
  );
});

/**
 * Applies zero-GC damped pose into the 16-bone skeleton.
 * Preserves exact vehicleIk.ts world hand/foot alignment by keeping Torso at +0.06
 * and splitting subtle head rotation across Neck (35%) and Head (65%).
 */
function applyPoseToBones(
  bones: THREE.Bone[],
  pose: ReturnType<typeof createPoseBuffer>,
  lambda: number,
  dt: number,
  snap: boolean,
): void {
  const damp = THREE.MathUtils.damp;
  const setVal = (cur: number, target: number) => (snap || lambda <= 0 ? target : damp(cur, target, lambda, dt));

  const hips = bones[BONE_INDEX.HIPS];
  const torso = bones[BONE_INDEX.TORSO];
  const neck = bones[BONE_INDEX.NECK];
  const head = bones[BONE_INDEX.HEAD];
  const armL = bones[BONE_INDEX.ARM_L];
  const foreL = bones[BONE_INDEX.FOREARM_L];
  const armR = bones[BONE_INDEX.ARM_R];
  const foreR = bones[BONE_INDEX.FOREARM_R];
  const legL = bones[BONE_INDEX.LEG_L];
  const shinL = bones[BONE_INDEX.SHIN_L];
  const legR = bones[BONE_INDEX.LEG_R];
  const shinR = bones[BONE_INDEX.SHIN_R];

  hips.position.y = setVal(hips.position.y, 0.88 + pose.bodyY);
  hips.rotation.x = setVal(hips.rotation.x, pose.bodyRotX);
  hips.rotation.z = setVal(hips.rotation.z, pose.bodyRotZ);

  torso.rotation.x = setVal(torso.rotation.x, pose.torsoRotX);
  torso.rotation.y = setVal(torso.rotation.y, pose.torsoRotY);
  torso.rotation.z = setVal(torso.rotation.z, pose.torsoRotZ);

  neck.rotation.x = setVal(neck.rotation.x, pose.headRotX * 0.35);
  neck.rotation.y = setVal(neck.rotation.y, pose.headRotY * 0.35);
  neck.rotation.z = setVal(neck.rotation.z, pose.headRotZ * 0.35);

  head.rotation.x = setVal(head.rotation.x, pose.headRotX * 0.65);
  head.rotation.y = setVal(head.rotation.y, pose.headRotY * 0.65);
  head.rotation.z = setVal(head.rotation.z, pose.headRotZ * 0.65);

  armL.rotation.x = setVal(armL.rotation.x, pose.lArmX);
  armL.rotation.z = setVal(armL.rotation.z, pose.lArmZ);
  foreL.rotation.x = setVal(foreL.rotation.x, pose.lForearmX);

  armR.rotation.x = setVal(armR.rotation.x, pose.rArmX);
  armR.rotation.z = setVal(armR.rotation.z, pose.rArmZ);
  foreR.rotation.x = setVal(foreR.rotation.x, pose.rForearmX);

  legL.rotation.x = setVal(legL.rotation.x, pose.lLegX);
  legL.rotation.z = setVal(legL.rotation.z, pose.lLegZ);
  shinL.rotation.x = setVal(shinL.rotation.x, pose.lShinX);

  legR.rotation.x = setVal(legR.rotation.x, pose.rLegX);
  legR.rotation.z = setVal(legR.rotation.z, pose.rLegZ);
  shinR.rotation.x = setVal(shinR.rotation.x, pose.rShinX);
}
