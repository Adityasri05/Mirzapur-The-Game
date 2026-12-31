import { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { VehicleCategory } from '../../types/game';
import type { VehicleDriverDescriptor } from '../../systems/vehicleOccupancy';
import { VEHICLE_SEAT_ANCHORS } from '../../systems/vehicleSeatAnchors';
import { getTirePbrMaps } from '../../systems/pbrMaps';
import { SHARED_NORMAL_SCALES } from '../../engine/rendererConfig';
import {
  getClearcoatMaterial,
  getSharedContactShadowMaterial,
  getSharedStandardMaterial,
  getSharedTexturedMaterial,
} from '../../engine/materialRegistry';
import { CharacterMesh, type CharacterAnimState } from './CharacterMesh';

export interface VehicleRigHandle {
  setState: (
    speed: number,
    wheelSpin: number,
    steerAngle: number,
    brakeOn: boolean,
    headlightsOn: boolean,
    sirenPhase?: number,
    accel?: number,
    leanAngle?: number,
    doorOpen?: number,
  ) => void;
}

export interface VehicleMeshProps {
  bikeId?:string;
  category: VehicleCategory;
  color: string;
  accentColor?: string;
  variant?: 'standard' | 'police' | 'cargo' | 'taxi';
  shadowsEnabled?: boolean;
  /** Render lightweight silhouette details beyond ~40m while keeping cabin glass + driver visible */
  lodTier?: 'high' | 'low';
  /** Optional visible seated driver/rider inside vehicle transform */
  driver?: VehicleDriverDescriptor | null;
  /** Set false in first-person camera mode so player camera doesn't clip own driver head */
  showDriver?: boolean;
  /** Optional live driver steer override */
  driverLod?: 'full' | 'mid' | 'driver_low';
  /** Backward-compatible optional props used by static parked scenery */
  showContactShadow?: boolean;
  lightsOn?: boolean;
}

interface SharedVehGeos {
  box: THREE.BoxGeometry;
  cyl8: THREE.CylinderGeometry;
  cyl12: THREE.CylinderGeometry;
  cyl16: THREE.CylinderGeometry;
  torusRim: THREE.TorusGeometry;
  steeringWheel: THREE.TorusGeometry;
  shadowDisc: THREE.PlaneGeometry;
  // Sculpted lower hulls & roofs (NO solid greenhouse blocking driver!)
  autoNose: THREE.ExtrudeGeometry;
  autoCanopy: THREE.ExtrudeGeometry;
  sedanHoodDeck: THREE.ExtrudeGeometry;
  scooterApron: THREE.ExtrudeGeometry;
  bikeTank: THREE.ExtrudeGeometry;
  truckTarp: THREE.CylinderGeometry;
}

let _vehGeos: SharedVehGeos | null = null;

function createRoundedExtrude(
  pts: Array<[number, number]>,
  width: number,
  bevelSize = 0.04,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();
  geo.rotateY(Math.PI * 0.5); // Shape X -> +Z, extrude width along X
  geo.computeVertexNormals();
  return geo;
}

function getVehGeos(): SharedVehGeos {
  if (_vehGeos) return _vehGeos;

  const autoNose = createRoundedExtrude(
    [
      [-1.18, 0.28],
      [-0.56, 0.28],
      [-0.56, 0.88],
      [-0.88, 0.96],
      [-1.16, 0.72],
    ],
    1.14,
    0.05,
  );

  const autoCanopy = createRoundedExtrude(
    [
      [-0.84, 0.0],
      [1.14, 0.0],
      [1.18, 0.14],
      [0.72, 0.26],
      [-0.52, 0.26],
      [-0.88, 0.1],
    ],
    1.22,
    0.04,
  );

  // Sculpted sedan lower body beltline only (window greenhouse is completely HOLLOW!)
  const sedanHoodDeck = createRoundedExtrude(
    [
      [-2.05, 0.28],
      [2.05, 0.28],
      [2.02, 0.82],
      [1.36, 0.86],
      [-1.18, 0.86],
      [-2.0, 0.76],
      [-2.08, 0.48],
    ],
    1.68,
    0.06,
  );

  const scooterApron = createRoundedExtrude(
    [
      [-0.68, 0.2],
      [-0.36, 0.2],
      [-0.32, 0.82],
      [-0.58, 0.88],
      [-0.72, 0.52],
    ],
    0.42,
    0.04,
  );

  const bikeTank = createRoundedExtrude(
    [
      [-0.42, 0.0],
      [0.14, 0.0],
      [0.2, 0.16],
      [-0.08, 0.26],
      [-0.38, 0.18],
    ],
    0.26,
    0.04,
  );

  const truckTarp = new THREE.CylinderGeometry(1.12, 1.12, 4.68, 12, 1, false, 0, Math.PI);
  truckTarp.rotateZ(Math.PI * 0.5);
  truckTarp.rotateY(Math.PI * 0.5);
  truckTarp.scale(1.0, 0.42, 1.0);
  truckTarp.computeVertexNormals();

  _vehGeos = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
    cyl12: new THREE.CylinderGeometry(1, 1, 1, 12),
    cyl16: new THREE.CylinderGeometry(1, 1, 1, 16),
    torusRim: new THREE.TorusGeometry(0.68, 0.08, 6, 14),
    steeringWheel: new THREE.TorusGeometry(0.16, 0.022, 6, 14),
    shadowDisc: new THREE.PlaneGeometry(1, 1),
    autoNose,
    autoCanopy,
    sedanHoodDeck,
    scooterApron,
    bikeTank,
    truckTarp,
  };
  return _vehGeos;
}

function getSharedVehicleMats(color: string, accentColor: string | undefined, variant: string) {
  const isPolice = variant === 'police';
  const bodyHex = isPolice ? '#f0ede4' : color;
  const trimHex = accentColor ?? (isPolice ? '#1e3552' : '#2a2d31');

  const body = getClearcoatMaterial({
    color: bodyHex,
    roughness: 0.3,
    metalness: 0.36,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
  });
  const bodyFlat = getSharedStandardMaterial({
    color: bodyHex,
    roughness: 0.46,
    metalness: 0.24,
  });
  const trim = getSharedStandardMaterial({
    color: trimHex,
    roughness: 0.42,
    metalness: 0.28,
  });
  const tire = getSharedTexturedMaterial('veh_tire_pbr_v1', () => {
    const pbr = getTirePbrMaps(3, 1);
    return new THREE.MeshStandardMaterial({
      color: '#1b1d20',
      normalMap: pbr.normalMap,
      normalScale: SHARED_NORMAL_SCALES.s075,
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    });
  });
  const rim = getSharedStandardMaterial({ color: '#b9c0c7', roughness: 0.26, metalness: 0.88 });
  const chrome = getSharedStandardMaterial({ color: '#dfe4e8', roughness: 0.16, metalness: 0.95 });
  const darkMetal = getSharedStandardMaterial({ color: '#272b30', roughness: 0.56, metalness: 0.65 });
  const interior = getSharedStandardMaterial({ color: '#2d2824', roughness: 0.88, metalness: 0.04 });
  const seatLeather = getSharedStandardMaterial({ color: '#3b322b', roughness: 0.8, metalness: 0.05 });
  const woodBed = getSharedStandardMaterial({ color: '#78502e', roughness: 0.86, metalness: 0.02 });
  const tarp = getSharedStandardMaterial({ color: '#355240', roughness: 0.94, metalness: 0.0 });
  const plateWhite = getSharedStandardMaterial({ color: '#ece9de', roughness: 0.55 });
  const plateYellow = getSharedStandardMaterial({ color: '#e6b832', roughness: 0.5 });
  const glass = getSharedStandardMaterial({
    color: '#88a8b8',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headlight = getSharedStandardMaterial({
    color: '#fff6de',
    emissive: '#ffe7aa',
    emissiveIntensity: 0.45,
    roughness: 0.15,
  });
  const taillight = getSharedStandardMaterial({
    color: '#b5241e',
    emissive: '#ff2b1c',
    emissiveIntensity: 0.4,
    roughness: 0.22,
  });
  const indicator = getSharedStandardMaterial({
    color: '#e59a24',
    roughness: 0.3,
  });
  const policeRed = getSharedStandardMaterial({
    color: '#ff2b2b',
    emissive: '#ff1f1f',
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  const policeBlue = getSharedStandardMaterial({
    color: '#267dff',
    emissive: '#1e6bff',
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });

  return {
    body,
    bodyFlat,
    trim,
    tire,
    rim,
    chrome,
    darkMetal,
    interior,
    seatLeather,
    woodBed,
    tarp,
    plateWhite,
    plateYellow,
    glass,
    headlight,
    taillight,
    indicator,
    policeRed,
    policeBlue,
  };
}

/** Shared reusable wheel assembly (tire + rim hub + optional spokes) */
function WheelUnit({
  radius,
  width,
  x,
  y,
  z,
  isFront,
  tireMat,
  rimMat,
  darkMat,
  spoked = false,
  geo,
}: {
  radius: number;
  width: number;
  x: number;
  y: number;
  z: number;
  isFront?: boolean;
  tireMat: THREE.Material;
  rimMat: THREE.Material;
  darkMat: THREE.Material;
  spoked?: boolean;
  geo: SharedVehGeos;
}) {
  const wheelBody = (
    <group userData={{ vehRole: 'wheel' }}>
      <mesh
        geometry={geo.cyl16}
        material={tireMat}
        rotation={[0, 0, Math.PI * 0.5]}
        scale={[radius, width, radius]}
      />
      <mesh
        geometry={geo.cyl12}
        material={rimMat}
        rotation={[0, 0, Math.PI * 0.5]}
        scale={[radius * (spoked ? 0.62 : 0.56), width * 1.05, radius * (spoked ? 0.62 : 0.56)]}
      />
      <mesh
        geometry={geo.cyl8}
        material={darkMat}
        rotation={[0, 0, Math.PI * 0.5]}
        scale={[radius * 0.22, width * 1.12, radius * 0.22]}
      />
      <mesh
        geometry={geo.box}
        material={rimMat}
        scale={[width * 1.1, radius * 0.88, radius * 0.1]}
      />
    </group>
  );

  if (isFront) {
    return (
      <group position={[x, y, z]} userData={{ vehRole: 'frontSteer' }}>
        {wheelBody}
      </group>
    );
  }
  return <group position={[x, y, z]}>{wheelBody}</group>;
}

/** Shared interior seat (cushion + angled backrest + headrest) */
function CabinSeat({
  x,
  seatTopY,
  z,
  width = 0.48,
  mat,
  geo,
}: {
  x: number;
  seatTopY: number;
  z: number;
  width?: number;
  mat: THREE.Material;
  geo: SharedVehGeos;
}) {
  return (
    <group position={[x, seatTopY, z]}>
      <mesh geometry={geo.box} material={mat} position={[0, -0.045, 0.02]} scale={[width, 0.09, 0.46]} />
      <mesh geometry={geo.box} material={mat} position={[0, 0.24, 0.23]} rotation={[-0.14, 0, 0]} scale={[width * 0.94, 0.52, 0.09]} />
      <mesh geometry={geo.box} material={mat} position={[0, 0.56, 0.27]} scale={[width * 0.5, 0.14, 0.08]} />
    </group>
  );
}

/** Shared interior dashboard + steering column + animated steering wheel */
function DashboardAndWheel({
  steerX,
  steerY,
  steerZ,
  dashWidth,
  dashY,
  dashZ,
  interiorMat,
  darkMat,
  geo,
}: {
  steerX: number;
  steerY: number;
  steerZ: number;
  dashWidth: number;
  dashY: number;
  dashZ: number;
  interiorMat: THREE.Material;
  darkMat: THREE.Material;
  geo: SharedVehGeos;
}) {
  return (
    <group>
      <mesh geometry={geo.box} material={interiorMat} position={[0, dashY, dashZ]} scale={[dashWidth, 0.24, 0.34]} />
      <mesh geometry={geo.cyl8} material={darkMat} position={[steerX, steerY - 0.06, steerZ - 0.08]} rotation={[0.92, 0, 0]} scale={[0.028, 0.28, 0.028]} />
      <group position={[steerX, steerY, steerZ]} rotation={[-0.45, 0, 0]} userData={{ vehRole: 'steeringWheel' }}>
        <mesh geometry={geo.steeringWheel} material={darkMat} />
        <mesh geometry={geo.box} material={darkMat} scale={[0.3, 0.032, 0.025]} />
        <mesh geometry={geo.box} material={darkMat} position={[0, -0.07, 0]} scale={[0.032, 0.14, 0.025]} />
      </group>
    </group>
  );
}

/** Reusable hollow-window cabin greenhouse pillars + transparent glass panes (depthWrite: false) */
function Pillar({
  x,
  y1,
  z1,
  y2,
  z2,
  mat,
  thickness = 0.065,
  geo,
}: {
  x: number;
  y1: number;
  z1: number;
  y2: number;
  z2: number;
  mat: THREE.Material;
  thickness?: number;
  geo: SharedVehGeos;
}) {
  const dy = y2 - y1;
  const dz = z2 - z1;
  const len = Math.hypot(dy, dz);
  const angle = Math.atan2(dz, dy);
  return (
    <mesh
      geometry={geo.box}
      material={mat}
      position={[x, (y1 + y2) * 0.5, (z1 + z2) * 0.5]}
      rotation={[angle, 0, 0]}
      scale={[thickness, len, thickness]}
    />
  );
}

/**
 * Multi-class sculpted Indian vehicle mesh with HOLLOW cabins, transparent tinted glazing,
 * visible interiors, rotating steering wheels, and an integrated child driver inside the
 * bounce transform so drivers move, turn, lean, and bounce seamlessly with every vehicle.
 */
export const VehicleMesh = memo(
  forwardRef<VehicleRigHandle, VehicleMeshProps>(function VehicleMesh(
    {
      category,
      color,
      accentColor,
      variant = 'standard',
      shadowsEnabled = true,
      lodTier = 'high',
      driver = null,
      showDriver = true,
      driverLod,
      showContactShadow = true,
      lightsOn = false,
    },
    ref,
  ) {
    const rootRef = useRef<THREE.Group>(null);
    const bodyBounceRef = useRef<THREE.Group>(null);
    const wheelRefs = useRef<THREE.Object3D[]>([]);
    const frontSteerRefs = useRef<THREE.Object3D[]>([]);
    const steerWheelRef = useRef<THREE.Object3D | null>(null);
    const driverDoorRef = useRef<THREE.Object3D | null>(null);
    const headlightMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const taillightMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const sirenRedMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const sirenBlueMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const driverAnimRef = useRef<CharacterAnimState>({
      mode: VEHICLE_SEAT_ANCHORS[category].driverPose,
      lod: driverLod ?? (lodTier === 'low' ? 'driver_low' : 'mid'),
      seatHeight: VEHICLE_SEAT_ANCHORS[category].seatCushionTopY,
      steerAngle: 0,
      vehicleCategory: category,
      vehicleAccel: 0,
      vehicleLean: 0,
    });
    const collectedRef = useRef(false);

    const geo = useMemo(() => getVehGeos(), []);
    const mats = useMemo(
      () => getSharedVehicleMats(color, accentColor, variant),
      [color, accentColor, variant],
    );
    const shadowMat = getSharedContactShadowMaterial(0.36);

    const isLow = lodTier === 'low';
    const isPolice = variant === 'police';
    const isCommercial = variant === 'taxi' || variant === 'cargo' || category === 'auto' || category === 'truck' || category === 'pickup';
    const plateMat = isCommercial ? mats.plateYellow : mats.plateWhite;
    const seatAnchor = VEHICLE_SEAT_ANCHORS[category];

    // Keep live driverAnimRef synced with prop changes
    driverAnimRef.current.mode = seatAnchor.driverPose;
    driverAnimRef.current.seatHeight = seatAnchor.seatCushionTopY;
    driverAnimRef.current.lod = driverLod ?? (isLow ? 'driver_low' : 'mid');
    driverAnimRef.current.vehicleCategory = category;

    const ensureRefsCollected = () => {
      if (collectedRef.current || !rootRef.current) return;
      collectedRef.current = true;
      wheelRefs.current = [];
      frontSteerRefs.current = [];
      steerWheelRef.current = null;
      driverDoorRef.current = null;
      rootRef.current.traverse((obj) => {
        const role = obj.userData?.vehRole;
        if (role === 'wheel') wheelRefs.current.push(obj);
        else if (role === 'frontSteer') frontSteerRefs.current.push(obj);
        else if (role === 'steeringWheel') steerWheelRef.current = obj;
        else if (role === 'driverDoor') driverDoorRef.current = obj;
      });
    };

    // Mutable local lamp materials only for police strobe / active brake & headlight feedback
    const dynamicHeadlightMat = useMemo(
      () =>
        new THREE.MeshStandardMaterial({
          color: '#fff6de',
          emissive: '#ffe7aa',
          emissiveIntensity: lightsOn ? 2.4 : 0.4,
          roughness: 0.14,
        }),
      [lightsOn],
    );
    const dynamicTaillightMat = useMemo(
      () =>
        new THREE.MeshStandardMaterial({
          color: '#b5241e',
          emissive: '#ff2b1c',
          emissiveIntensity: lightsOn ? 1.15 : 0.35,
          roughness: 0.22,
        }),
      [lightsOn],
    );
    headlightMatRef.current = dynamicHeadlightMat;
    taillightMatRef.current = dynamicTaillightMat;

    useEffect(() => {
      return () => {
        dynamicHeadlightMat.dispose();
        dynamicTaillightMat.dispose();
        sirenRedMatRef.current?.dispose();
        sirenBlueMatRef.current?.dispose();
      };
    }, [dynamicHeadlightMat, dynamicTaillightMat]);

    useImperativeHandle(ref, () => ({
      setState(speed, wheelSpin, steerAngle, brakeOn, headlightsOn, sirenPhase = 0, accel = 0, leanAngle = 0, doorOpen = 0) {
        ensureRefsCollected();
        for (let i = 0; i < wheelRefs.current.length; i++) {
          wheelRefs.current[i].rotation.x = wheelSpin;
        }
        for (let i = 0; i < frontSteerRefs.current.length; i++) {
          frontSteerRefs.current[i].rotation.y = steerAngle;
        }
        if (steerWheelRef.current) {
          steerWheelRef.current.rotation.z = -steerAngle * 2.4;
        }
        if (driverDoorRef.current) {
          driverDoorRef.current.rotation.y = THREE.MathUtils.clamp(doorOpen, 0, 1) * 1.05;
        }
        driverAnimRef.current.steerAngle = steerAngle;
        driverAnimRef.current.speed = Math.abs(speed);
        driverAnimRef.current.vehicleAccel = accel;
        driverAnimRef.current.vehicleLean = leanAngle;

        if (bodyBounceRef.current) {
          const bounce = Math.abs(speed) > 0.35 ? Math.sin(wheelSpin * 2.2) * 0.011 : 0;
          bodyBounceRef.current.position.y = bounce;
        }
        if (headlightMatRef.current) {
          headlightMatRef.current.emissiveIntensity = headlightsOn ? 2.4 : 0.35;
        }
        if (taillightMatRef.current) {
          taillightMatRef.current.emissiveIntensity = brakeOn ? 2.8 : headlightsOn ? 1.15 : 0.3;
        }
        if (sirenRedMatRef.current && sirenBlueMatRef.current) {
          const pulse = Math.sin(sirenPhase * 12) > 0;
          sirenRedMatRef.current.emissiveIntensity = pulse ? 3.2 : 0.25;
          sirenBlueMatRef.current.emissiveIntensity = pulse ? 0.25 : 3.2;
        }
      },
    }));

    const shadowDims: Record<VehicleCategory, [number, number]> = {
      motorcycle: [1.05, 2.35],
      scooter: [0.95, 2.0],
      auto: [1.55, 2.9],
      sedan: [2.15, 4.7],
      suv: [2.3, 4.95],
      jeep: [2.1, 4.35],
      pickup: [2.2, 5.2],
      truck: [2.85, 7.9],
    };
    const [shW, shL] = shadowDims[category];

    const driverNode =
      driver && showDriver ? (
        <group
          position={[
            seatAnchor.driverRootPos.x,
            seatAnchor.driverRootPos.y,
            seatAnchor.driverRootPos.z,
          ]}
        >
          <CharacterMesh
            shirtColor={driver.shirtColor}
            pantsColor={driver.pantsColor}
            skinColor={driver.skinColor}
            hairColor={driver.hairColor}
            accentColor={driver.accentColor}
            outfitStyle={driver.outfitStyle}
            appearance={driver.appearance}
            mode={seatAnchor.driverPose}
            seatHeight={seatAnchor.seatCushionTopY}
            lodTier={driverLod ?? (isLow ? 'driver_low' : 'mid')}
            showContactShadow={false}
            shadowsEnabled={false}
            animStateRef={driverAnimRef}
          />
        </group>
      ) : null;

    return (
      <group ref={rootRef}>
        {/* Ground contact shadow */}
        {showContactShadow && (
          <mesh
            geometry={geo.shadowDisc}
            material={shadowMat}
            position={[0, 0.015, 0]}
            rotation={[-Math.PI * 0.5, 0, 0]}
            scale={[shW, shL, 1]}
          />
        )}

        {/* Suspension bounce group holds body shell, interior, glazing AND seated driver */}
        <group ref={bodyBounceRef}>
          {category === 'motorcycle' && (
            <group>
              {/* Frame, engine block & exhaust */}
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.52, 0.0]} scale={[0.24, 0.34, 0.72]} castShadow={shadowsEnabled} />
              <mesh geometry={geo.cyl12} material={mats.chrome} position={[0.16, 0.34, 0.44]} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.045, 0.92, 0.045]} />
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.38, -0.02]} scale={[0.58, 0.04, 0.04]} />
              {/* Sculpted fuel tank & stepped seat */}
              <mesh geometry={geo.bikeTank} material={mats.body} position={[0, 0.76, -0.18]} castShadow={shadowsEnabled} />
              <mesh geometry={geo.box} material={mats.seatLeather} position={[0, 0.74, 0.28]} scale={[0.28, 0.1, 0.74]} />
              <mesh geometry={geo.box} material={mats.bodyFlat} position={[0, 0.68, 0.72]} scale={[0.26, 0.12, 0.34]} />
              {/* Front forks, round headlamp, handlebars & mirrors */}
              <group position={[0, 0.68, -0.58]} userData={{ vehRole: 'frontSteer' }}>
                {[-0.1, 0.1].map((fx) => (
                  <mesh key={fx} geometry={geo.cyl8} material={mats.chrome} position={[fx, -0.1, -0.06]} rotation={[0.32, 0, 0]} scale={[0.024, 0.74, 0.024]} />
                ))}
                <mesh geometry={geo.cyl12} material={mats.chrome} position={[0, 0.22, -0.18]} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.1, 0.1, 0.1]} />
                <mesh geometry={geo.cyl12} material={dynamicHeadlightMat} position={[0, 0.22, -0.24]} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.088, 0.025, 0.088]} />
                <mesh geometry={geo.cyl8} material={mats.chrome} position={[0, 0.32, 0.12]} rotation={[0, 0, Math.PI * 0.5]} scale={[0.018, 0.66, 0.018]} />
                {[-0.31, 0.31].map((gx) => (
                  <mesh key={gx} geometry={geo.cyl8} material={mats.tire} position={[gx, 0.32, 0.14]} rotation={[0, 0, Math.PI * 0.5]} scale={[0.024, 0.12, 0.024]} />
                ))}
              </group>
              {/* Taillight & rear plate */}
              <mesh geometry={geo.box} material={dynamicTaillightMat} position={[0, 0.69, 0.9]} scale={[0.14, 0.065, 0.04]} />
              <mesh geometry={geo.box} material={plateMat} position={[0, 0.56, 0.92]} scale={[0.2, 0.1, 0.02]} />
              {driverNode}
            </group>
          )}

          {category === 'scooter' && (
            <group>
              <mesh geometry={geo.scooterApron} material={mats.body} position={[0, 0.5, 0.04]} castShadow={shadowsEnabled} />
              <mesh geometry={geo.box} material={mats.body} position={[0, 0.28, 0.04]} scale={[0.4, 0.1, 0.72]} />
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.335, -0.02]} scale={[0.36, 0.02, 0.42]} />
              {/* Side cowls & seat */}
              <mesh geometry={geo.box} material={mats.body} position={[0, 0.5, 0.38]} scale={[0.44, 0.36, 0.78]} castShadow={shadowsEnabled} />
              <mesh geometry={geo.box} material={mats.seatLeather} position={[0, 0.7, 0.28]} scale={[0.34, 0.1, 0.68]} />
              {/* Handlebar shroud + headlamp */}
              <group position={[0, 0.92, -0.46]} userData={{ vehRole: 'frontSteer' }}>
                <mesh geometry={geo.box} material={mats.body} scale={[0.56, 0.14, 0.18]} />
                <mesh geometry={geo.box} material={dynamicHeadlightMat} position={[0, 0.0, -0.095]} scale={[0.16, 0.09, 0.02]} />
                <mesh geometry={geo.cyl8} material={mats.tire} position={[-0.29, 0, 0.02]} rotation={[0, 0, Math.PI * 0.5]} scale={[0.022, 0.1, 0.022]} />
                <mesh geometry={geo.cyl8} material={mats.tire} position={[0.29, 0, 0.02]} rotation={[0, 0, Math.PI * 0.5]} scale={[0.022, 0.1, 0.022]} />
              </group>
              <mesh geometry={geo.box} material={dynamicTaillightMat} position={[0, 0.58, 0.78]} scale={[0.18, 0.08, 0.04]} />
              <mesh geometry={geo.box} material={plateMat} position={[0, 0.42, 0.79]} scale={[0.2, 0.1, 0.02]} />
              {driverNode}
            </group>
          )}

          {category === 'auto' && (
            <group>
              {/* Classic Indian green/yellow auto-rickshaw body */}
              <mesh geometry={geo.box} material={mats.bodyFlat} position={[0, 0.38, 0.15]} scale={[1.22, 0.22, 2.02]} castShadow={shadowsEnabled} />
              <mesh geometry={geo.autoNose} material={mats.bodyFlat} position={[0, 0.6, 0.06]} castShadow={shadowsEnabled} />
              {/* Rear side waist panels */}
              {[-0.58, 0.58].map((sx) => (
                <mesh key={sx} geometry={geo.box} material={mats.bodyFlat} position={[sx, 0.68, 0.65]} scale={[0.06, 0.46, 1.05]} castShadow={shadowsEnabled} />
              ))}
              <mesh geometry={geo.box} material={mats.bodyFlat} position={[0, 0.72, 1.15]} scale={[1.2, 0.54, 0.06]} />
              {/* Canopy pillars & curved roof (underside at y = 1.66) */}
              <Pillar x={-0.56} y1={0.86} z1={-0.78} y2={1.68} z2={-0.74} mat={mats.darkMetal} thickness={0.048} geo={geo} />
              <Pillar x={0.56} y1={0.86} z1={-0.78} y2={1.68} z2={-0.74} mat={mats.darkMetal} thickness={0.048} geo={geo} />
              <Pillar x={-0.56} y1={0.88} z1={1.12} y2={1.68} z2={1.08} mat={mats.darkMetal} thickness={0.048} geo={geo} />
              <Pillar x={0.56} y1={0.88} z1={1.12} y2={1.68} z2={1.08} mat={mats.darkMetal} thickness={0.048} geo={geo} />
              <mesh geometry={geo.autoCanopy} material={mats.trim} position={[0, 1.66, 0.14]} castShadow={shadowsEnabled} />
              {/* Transparent front windshield (driver crystal clear inside!) */}
              <mesh geometry={geo.box} material={mats.glass} position={[0, 1.28, -0.78]} rotation={[-0.08, 0, 0]} scale={[1.08, 0.72, 0.02]} renderOrder={2} />
              {/* Interior: driver bench & passenger rear bench + handlebar */}
              <CabinSeat x={0} seatTopY={0.62} z={-0.32} width={0.48} mat={mats.seatLeather} geo={geo} />
              <mesh geometry={geo.box} material={mats.seatLeather} position={[0, 0.64, 0.72]} scale={[1.04, 0.1, 0.44]} />
              <mesh geometry={geo.box} material={mats.seatLeather} position={[0, 0.94, 0.96]} scale={[1.04, 0.48, 0.09]} />
              <mesh geometry={geo.cyl8} material={mats.darkMetal} position={[0, 0.88, -0.78]} rotation={[0, 0, Math.PI * 0.5]} scale={[0.022, 0.54, 0.022]} />
              {/* Lamps & plates */}
              {[-0.36, 0.36].map((lx) => (
                <mesh key={lx} geometry={geo.cyl12} material={dynamicHeadlightMat} position={[lx, 0.62, -1.16]} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.09, 0.04, 0.09]} />
              ))}
              {[-0.44, 0.44].map((lx) => (
                <mesh key={lx} geometry={geo.box} material={dynamicTaillightMat} position={[lx, 0.58, 1.19]} scale={[0.14, 0.08, 0.03]} />
              ))}
              <mesh geometry={geo.box} material={plateMat} position={[0, 0.44, -1.18]} scale={[0.36, 0.1, 0.02]} />
              <mesh geometry={geo.box} material={plateMat} position={[0, 0.44, 1.19]} scale={[0.36, 0.1, 0.02]} />
              {driverNode}
            </group>
          )}

          {category === 'sedan' && (
            <group>
              {/* Lower sculpted hull ONLY (hollow interior from y=0.86 to roof y=1.44!) */}
              <mesh geometry={geo.sedanHoodDeck} material={mats.body} position={[0, 0.57, 0]} castShadow={shadowsEnabled} receiveShadow />
              {/* Side sills, bumpers, grille & plates */}
              <mesh geometry={geo.box} material={mats.chrome} position={[0, 0.44, -2.12]} scale={[1.76, 0.12, 0.16]} />
              <mesh geometry={geo.box} material={mats.chrome} position={[0, 0.46, 2.12]} scale={[1.76, 0.12, 0.16]} />
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.64, -2.1]} scale={[0.88, 0.18, 0.08]} />
              <mesh geometry={geo.box} material={plateMat} position={[0, 0.48, -2.21]} scale={[0.42, 0.1, 0.02]} />
              <mesh geometry={geo.box} material={plateMat} position={[0, 0.52, 2.21]} scale={[0.42, 0.1, 0.02]} />
              {/* Roof slab (underside at y = 1.44) */}
              <mesh geometry={geo.box} material={mats.body} position={[0, 1.47, 0.16]} scale={[1.48, 0.06, 1.72]} castShadow={shadowsEnabled} />
              {/* Hollow greenhouse pillars (A, B, C) */}
              {[-0.72, 0.72].map((px) => (
                <group key={px}>
                  <Pillar x={px} y1={0.85} z1={-1.12} y2={1.45} z2={-0.66} mat={mats.body} thickness={0.072} geo={geo} />
                  <Pillar x={px} y1={0.85} z1={0.22} y2={1.45} z2={0.2} mat={mats.darkMetal} thickness={0.062} geo={geo} />
                  <Pillar x={px} y1={0.85} z1={1.34} y2={1.45} z2={0.98} mat={mats.body} thickness={0.082} geo={geo} />
                </group>
              ))}
              {/* Transparent tinted glazing around HOLLOW cabin */}
              <mesh geometry={geo.box} material={mats.glass} position={[0, 1.15, -0.89]} rotation={[-0.66, 0, 0]} scale={[1.38, 0.72, 0.02]} renderOrder={2} />
              <mesh geometry={geo.box} material={mats.glass} position={[0, 1.15, 1.16]} rotation={[0.56, 0, 0]} scale={[1.38, 0.68, 0.02]} renderOrder={2} />
              {[-0.72, 0.72].map((gx) => (
                <mesh key={gx} geometry={geo.box} material={mats.glass} position={[gx, 1.15, 0.12]} scale={[0.02, 0.56, 1.88]} renderOrder={2} />
              ))}
              {/* Cabin interior: floor tub, front seats, rear bench, dashboard, steering wheel */}
              <mesh geometry={geo.box} material={mats.interior} position={[0, 0.34, 0.1]} scale={[1.42, 0.08, 1.85]} />
              <CabinSeat x={0.38} seatTopY={0.45} z={-0.06} mat={mats.seatLeather} geo={geo} />
              <CabinSeat x={-0.38} seatTopY={0.45} z={-0.06} mat={mats.seatLeather} geo={geo} />
              <mesh geometry={geo.box} material={mats.seatLeather} position={[0, 0.48, 0.82]} scale={[1.32, 0.1, 0.44]} />
              <DashboardAndWheel steerX={0.38} steerY={0.8} steerZ={-0.58} dashWidth={1.4} dashY={0.76} dashZ={-0.74} interiorMat={mats.interior} darkMat={mats.darkMetal} geo={geo} />
              {/* Side mirrors & lamps */}
              {!isLow && [-0.94, 0.94].map((mx) => (
                <mesh key={mx} geometry={geo.box} material={mats.body} position={[mx, 0.92, -0.68]} scale={[0.16, 0.09, 0.1]} />
              ))}
              {[-0.58, 0.58].map((lx) => (
                <group key={lx}>
                  <mesh geometry={geo.box} material={dynamicHeadlightMat} position={[lx, 0.68, -2.1]} scale={[0.3, 0.13, 0.05]} />
                  <mesh geometry={geo.box} material={dynamicTaillightMat} position={[lx, 0.72, 2.09]} scale={[0.32, 0.12, 0.05]} />
                </group>
              ))}
              {driverNode}
            </group>
          )}

          {category === 'suv' && (
            <group>
              {/* Elevated SUV lower body */}
              <mesh geometry={geo.box} material={mats.body} position={[0, 0.78, 0]} scale={[1.82, 0.62, 4.48]} castShadow={shadowsEnabled} receiveShadow />
              {/* Front bumper, bull-bar, hood accent, grille */}
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.48, -2.28]} scale={[1.86, 0.18, 0.2]} />
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.48, 2.28]} scale={[1.86, 0.18, 0.2]} />
              <mesh geometry={geo.box} material={mats.chrome} position={[0, 0.84, -2.26]} scale={[1.05, 0.24, 0.08]} />
              <mesh geometry={geo.box} material={mats.body} position={[0, 1.12, -1.48]} scale={[1.64, 0.12, 1.48]} />
              {/* Roof (underside at y = 1.82) */}
              <mesh geometry={geo.box} material={mats.body} position={[0, 1.855, 0.46]} scale={[1.68, 0.07, 2.86]} castShadow={shadowsEnabled} />
              {!isLow && [-0.66, 0.66].map((rx) => (
                <mesh key={rx} geometry={geo.box} material={mats.darkMetal} position={[rx, 1.92, 0.48]} scale={[0.05, 0.06, 2.4]} />
              ))}
              {/* Hollow SUV greenhouse pillars */}
              {[-0.81, 0.81].map((px) => (
                <group key={px}>
                  <Pillar x={px} y1={1.08} z1={-0.96} y2={1.83} z2={-0.78} mat={mats.body} thickness={0.08} geo={geo} />
                  <Pillar x={px} y1={1.08} z1={0.18} y2={1.83} z2={0.18} mat={mats.darkMetal} thickness={0.07} geo={geo} />
                  <Pillar x={px} y1={1.08} z1={1.16} y2={1.83} z2={1.16} mat={mats.darkMetal} thickness={0.07} geo={geo} />
                  <Pillar x={px} y1={1.08} z1={1.96} y2={1.83} z2={1.88} mat={mats.body} thickness={0.09} geo={geo} />
                </group>
              ))}
              {/* Transparent glazing */}
              <mesh geometry={geo.box} material={mats.glass} position={[0, 1.46, -0.87]} rotation={[-0.24, 0, 0]} scale={[1.56, 0.72, 0.02]} renderOrder={2} />
              <mesh geometry={geo.box} material={mats.glass} position={[0, 1.46, 1.92]} rotation={[0.12, 0, 0]} scale={[1.52, 0.68, 0.02]} renderOrder={2} />
              {[-0.81, 0.81].map((gx) => (
                <mesh key={gx} geometry={geo.box} material={mats.glass} position={[gx, 1.46, 0.56]} scale={[0.02, 0.68, 2.7]} renderOrder={2} />
              ))}
              {/* Cabin interior */}
              <mesh geometry={geo.box} material={mats.interior} position={[0, 0.58, 0.4]} scale={[1.64, 0.08, 2.75]} />
              <CabinSeat x={0.42} seatTopY={0.78} z={-0.14} mat={mats.seatLeather} geo={geo} />
              <CabinSeat x={-0.42} seatTopY={0.78} z={-0.14} mat={mats.seatLeather} geo={geo} />
              <mesh geometry={geo.box} material={mats.seatLeather} position={[0, 0.8, 0.92]} scale={[1.52, 0.1, 0.48]} />
              <DashboardAndWheel steerX={0.42} steerY={1.12} steerZ={-0.68} dashWidth={1.58} dashY={1.06} dashZ={-0.84} interiorMat={mats.interior} darkMat={mats.darkMetal} geo={geo} />
              {/* Spare tire on tailgate, mirrors, lamps */}
              <mesh geometry={geo.cyl12} material={mats.tire} position={[0, 0.98, 2.34]} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.38, 0.22, 0.38]} />
              {!isLow && [-1.02, 1.02].map((mx) => (
                <mesh key={mx} geometry={geo.box} material={mats.darkMetal} position={[mx, 1.18, -0.78]} scale={[0.18, 0.12, 0.1]} />
              ))}
              {[-0.68, 0.68].map((lx) => (
                <group key={lx}>
                  <mesh geometry={geo.box} material={dynamicHeadlightMat} position={[lx, 0.86, -2.26]} scale={[0.32, 0.16, 0.05]} />
                  <mesh geometry={geo.box} material={dynamicTaillightMat} position={[lx, 0.92, 2.26]} scale={[0.24, 0.28, 0.05]} />
                </group>
              ))}
              <mesh geometry={geo.box} material={plateMat} position={[0, 0.52, -2.39]} scale={[0.42, 0.11, 0.02]} />
              {driverNode}
            </group>
          )}

          {category === 'jeep' && (
            <group>
              {/* Classic rugged Indian Jeep / Police Patrol Gypsy body */}
              <mesh geometry={geo.box} material={mats.body} position={[0, 0.76, 0.04]} scale={[1.68, 0.56, 3.92]} castShadow={shadowsEnabled} receiveShadow />
              {isPolice && (
                <mesh geometry={geo.box} material={mats.trim} position={[0, 0.84, 0.04]} scale={[1.7, 0.12, 3.94]} />
              )}
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.48, -1.96]} scale={[1.76, 0.16, 0.18]} />
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.48, 2.04]} scale={[1.76, 0.16, 0.18]} />
              <mesh geometry={geo.box} material={mats.body} position={[0, 1.06, -1.18]} scale={[1.48, 0.12, 1.38]} />
              {/* Vertical slat grille */}
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.82, -1.95]} scale={[0.88, 0.34, 0.06]} />
              {/* Hardtop/canvas roof (underside at y = 1.80) */}
              <mesh geometry={geo.box} material={isPolice ? mats.trim : mats.darkMetal} position={[0, 1.84, 0.54]} scale={[1.58, 0.08, 2.52]} castShadow={shadowsEnabled} />
              {/* Hollow pillars */}
              {[-0.76, 0.76].map((px) => (
                <group key={px}>
                  <Pillar x={px} y1={1.06} z1={-0.66} y2={1.82} z2={-0.6} mat={mats.body} thickness={0.072} geo={geo} />
                  <Pillar x={px} y1={1.06} z1={0.56} y2={1.82} z2={0.56} mat={mats.darkMetal} thickness={0.068} geo={geo} />
                  <Pillar x={px} y1={1.06} z1={1.78} y2={1.82} z2={1.76} mat={mats.darkMetal} thickness={0.072} geo={geo} />
                </group>
              ))}
              {/* Transparent glazing */}
              <mesh geometry={geo.box} material={mats.glass} position={[0, 1.44, -0.63]} rotation={[-0.08, 0, 0]} scale={[1.44, 0.7, 0.02]} renderOrder={2} />
              <mesh geometry={geo.box} material={mats.glass} position={[-0.76, 1.44, 0.0]} scale={[0.02, 0.62, 1.1]} renderOrder={2} />
              <mesh geometry={geo.box} material={mats.glass} position={[0.76, 1.44, 0.0]} scale={[0.02, 0.62, 1.1]} renderOrder={2} />
              {/* Interior */}
              <mesh geometry={geo.box} material={mats.interior} position={[0, 0.56, 0.42]} scale={[1.52, 0.08, 2.25]} />
              <CabinSeat x={0.4} seatTopY={0.76} z={0.04} mat={mats.seatLeather} geo={geo} />
              <CabinSeat x={-0.4} seatTopY={0.76} z={0.04} mat={mats.seatLeather} geo={geo} />
              <DashboardAndWheel steerX={0.4} steerY={1.1} steerZ={-0.5} dashWidth={1.48} dashY={1.04} dashZ={-0.62} interiorMat={mats.interior} darkMat={mats.darkMetal} geo={geo} />
              {/* Police strobe lightbar */}
              {isPolice && (
                <group position={[0, 1.94, 0.1]}>
                  <mesh geometry={geo.box} material={mats.darkMetal} scale={[1.04, 0.07, 0.24]} />
                  <mesh
                    geometry={geo.box}
                    material={
                      (sirenRedMatRef.current ??= new THREE.MeshStandardMaterial({
                        color: '#ff2b2b',
                        emissive: '#ff1f1f',
                        emissiveIntensity: 0.4,
                        roughness: 0.2,
                      }))
                    }
                    position={[-0.32, 0.05, 0]}
                    scale={[0.38, 0.1, 0.18]}
                  />
                  <mesh
                    geometry={geo.box}
                    material={
                      (sirenBlueMatRef.current ??= new THREE.MeshStandardMaterial({
                        color: '#267dff',
                        emissive: '#1e6bff',
                        emissiveIntensity: 0.4,
                        roughness: 0.2,
                      }))
                    }
                    position={[0.32, 0.05, 0]}
                    scale={[0.38, 0.1, 0.18]}
                  />
                </group>
              )}
              {/* Round classic headlights, spare rear wheel & plates */}
              {[-0.56, 0.56].map((lx) => (
                <group key={lx}>
                  <mesh geometry={geo.cyl12} material={dynamicHeadlightMat} position={[lx, 0.84, -1.96]} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.13, 0.04, 0.13]} />
                  <mesh geometry={geo.box} material={dynamicTaillightMat} position={[lx, 0.82, 2.02]} scale={[0.2, 0.16, 0.04]} />
                </group>
              ))}
              <mesh geometry={geo.cyl12} material={mats.tire} position={[0, 0.96, 2.08]} rotation={[Math.PI * 0.5, 0, 0]} scale={[0.35, 0.2, 0.35]} />
              <mesh geometry={geo.box} material={plateMat} position={[0, 0.5, -2.06]} scale={[0.42, 0.11, 0.02]} />
              {driverNode}
            </group>
          )}

          {category === 'pickup' && (
            <group>
              {/* Front chassis & hollow pickup cab */}
              <mesh geometry={geo.box} material={mats.body} position={[0, 0.72, -1.04]} scale={[1.76, 0.56, 2.48]} castShadow={shadowsEnabled} />
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.46, -2.32]} scale={[1.82, 0.16, 0.18]} />
              <mesh geometry={geo.box} material={mats.chrome} position={[0, 0.78, -2.29]} scale={[1.05, 0.22, 0.08]} />
              {/* Hollow cab roof (underside at y = 1.76) */}
              <mesh geometry={geo.box} material={mats.body} position={[0, 1.8, -0.58]} scale={[1.64, 0.08, 1.48]} castShadow={shadowsEnabled} />
              {[-0.78, 0.78].map((px) => (
                <group key={px}>
                  <Pillar x={px} y1={1.0} z1={-1.28} y2={1.78} z2={-1.12} mat={mats.body} thickness={0.075} geo={geo} />
                  <Pillar x={px} y1={1.0} z1={0.14} y2={1.78} z2={0.14} mat={mats.body} thickness={0.08} geo={geo} />
                </group>
              ))}
              {/* Transparent glazing */}
              <mesh geometry={geo.box} material={mats.glass} position={[0, 1.38, -1.2]} rotation={[-0.2, 0, 0]} scale={[1.5, 0.7, 0.02]} renderOrder={2} />
              <mesh geometry={geo.box} material={mats.glass} position={[0, 1.38, 0.14]} scale={[1.48, 0.66, 0.02]} renderOrder={2} />
              {[-0.78, 0.78].map((gx) => (
                <mesh key={gx} geometry={geo.box} material={mats.glass} position={[gx, 1.38, -0.52]} scale={[0.02, 0.62, 1.24]} renderOrder={2} />
              ))}
              {/* Interior */}
              <mesh geometry={geo.box} material={mats.interior} position={[0, 0.56, -0.58]} scale={[1.56, 0.08, 1.36]} />
              <CabinSeat x={0.4} seatTopY={0.74} z={-0.52} mat={mats.seatLeather} geo={geo} />
              <CabinSeat x={-0.4} seatTopY={0.74} z={-0.52} mat={mats.seatLeather} geo={geo} />
              <DashboardAndWheel steerX={0.4} steerY={1.08} steerZ={-1.04} dashWidth={1.52} dashY={1.0} dashZ={-1.16} interiorMat={mats.interior} darkMat={mats.darkMetal} geo={geo} />
              {/* Separate rear cargo bed with wooden side rails */}
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.58, 1.32]} scale={[1.8, 0.14, 2.26]} />
              <mesh geometry={geo.box} material={mats.woodBed} position={[0, 0.68, 1.32]} scale={[1.72, 0.08, 2.18]} />
              {[-0.86, 0.86].map((sx) => (
                <mesh key={sx} geometry={geo.box} material={mats.woodBed} position={[sx, 0.98, 1.32]} scale={[0.08, 0.56, 2.22]} castShadow={shadowsEnabled} />
              ))}
              <mesh geometry={geo.box} material={mats.woodBed} position={[0, 0.98, 2.4]} scale={[1.8, 0.56, 0.08]} />
              {/* Lamps & plates */}
              {[-0.64, 0.64].map((lx) => (
                <group key={lx}>
                  <mesh geometry={geo.box} material={dynamicHeadlightMat} position={[lx, 0.78, -2.3]} scale={[0.28, 0.14, 0.05]} />
                  <mesh geometry={geo.box} material={dynamicTaillightMat} position={[lx, 0.68, 2.44]} scale={[0.24, 0.12, 0.05]} />
                </group>
              ))}
              <mesh geometry={geo.box} material={plateMat} position={[0, 0.46, -2.42]} scale={[0.42, 0.11, 0.02]} />
              {driverNode}
            </group>
          )}

          {category === 'truck' && (
            <group>
              {/* Long steel frame chassis */}
              <mesh geometry={geo.box} material={mats.darkMetal} position={[0, 0.72, 0.1]} scale={[1.95, 0.24, 7.0]} />
              {/* Forward Indian lorry cab — HOLLOW cabin above y = 1.88! */}
              <mesh geometry={geo.box} material={mats.body} position={[0, 1.34, -2.5]} scale={[2.22, 1.06, 2.02]} castShadow={shadowsEnabled} />
              <mesh geometry={geo.box} material={mats.trim} position={[0, 0.88, -3.52]} scale={[2.26, 0.26, 0.18]} />
              <mesh geometry={geo.box} material={mats.chrome} position={[0, 1.24, -3.52]} scale={[1.4, 0.34, 0.08]} />
              {/* Cab roof + ornate sun visor (underside at y = 2.74) */}
              <mesh geometry={geo.box} material={mats.trim} position={[0, 2.8, -2.42]} scale={[2.24, 0.12, 1.88]} castShadow={shadowsEnabled} />
              <mesh geometry={geo.box} material={mats.indicator} position={[0, 2.72, -3.38]} rotation={[0.32, 0, 0]} scale={[2.2, 0.16, 0.18]} />
              {/* Hollow cab pillars */}
              {[-1.06, 1.06].map((px) => (
                <group key={px}>
                  <Pillar x={px} y1={1.86} z1={-3.38} y2={2.76} z2={-3.28} mat={mats.body} thickness={0.095} geo={geo} />
                  <Pillar x={px} y1={1.86} z1={-1.56} y2={2.76} z2={-1.56} mat={mats.body} thickness={0.11} geo={geo} />
                </group>
              ))}
              {/* Transparent glazing */}
              <mesh geometry={geo.box} material={mats.glass} position={[0, 2.28, -3.32]} rotation={[-0.1, 0, 0]} scale={[2.0, 0.78, 0.025]} renderOrder={2} />
              {[-1.06, 1.06].map((gx) => (
                <mesh key={gx} geometry={geo.box} material={mats.glass} position={[gx, 2.28, -2.44]} scale={[0.025, 0.76, 1.56]} renderOrder={2} />
              ))}
              {/* Tall cab interior */}
              <mesh geometry={geo.box} material={mats.interior} position={[0, 1.38, -2.42]} scale={[2.08, 0.08, 1.78]} />
              <CabinSeat x={0.56} seatTopY={1.62} z={-2.28} width={0.54} mat={mats.seatLeather} geo={geo} />
              <CabinSeat x={-0.56} seatTopY={1.62} z={-2.28} width={0.54} mat={mats.seatLeather} geo={geo} />
              <DashboardAndWheel steerX={0.56} steerY={1.98} steerZ={-2.8} dashWidth={2.02} dashY={1.88} dashZ={-3.04} interiorMat={mats.interior} darkMat={mats.darkMetal} geo={geo} />
              {/* Wooden stake cargo body + curved canvas tarp */}
              <mesh geometry={geo.box} material={mats.woodBed} position={[0, 1.58, 1.24]} scale={[2.32, 1.38, 4.72]} castShadow={shadowsEnabled} receiveShadow />
              {!isLow && [-0.8, 0.8, 2.4].map((rz) => (
                <mesh key={rz} geometry={geo.box} material={mats.trim} position={[0, 1.58, rz]} scale={[2.36, 1.4, 0.14]} />
              ))}
              <mesh geometry={geo.truckTarp} material={mats.tarp} position={[0, 2.24, 1.24]} castShadow={shadowsEnabled} />
              {/* Lamps & plates */}
              {[-0.84, 0.84].map((lx) => (
                <group key={lx}>
                  <mesh geometry={geo.box} material={dynamicHeadlightMat} position={[lx, 1.12, -3.53]} scale={[0.3, 0.18, 0.05]} />
                  <mesh geometry={geo.box} material={dynamicTaillightMat} position={[lx, 0.86, 3.62]} scale={[0.32, 0.14, 0.05]} />
                </group>
              ))}
              <mesh geometry={geo.box} material={plateMat} position={[0, 0.82, -3.62]} scale={[0.52, 0.14, 0.02]} />
              {driverNode}
            </group>
          )}

          {/* Pivoting RHD driver door panel for 4-wheelers (animates on vehicle enter/exit) */}
          {seatAnchor.doorHingeLocal && (
            <group
              position={[
                seatAnchor.doorHingeLocal.x,
                seatAnchor.doorHingeLocal.y,
                seatAnchor.doorHingeLocal.z,
              ]}
              userData={{ vehRole: 'driverDoor' }}
            >
              <mesh
                geometry={geo.box}
                material={mats.bodyFlat}
                position={[0.02, -0.02, 0.42]}
                scale={[0.04, 0.42, 0.84]}
              />
              <mesh
                geometry={geo.box}
                material={mats.darkMetal}
                position={[0.045, 0.12, 0.66]}
                scale={[0.025, 0.035, 0.12]}
              />
            </group>
          )}
        </group>

        {/* Wheels (always grounded precisely at y = wheelRadius so bottom kisses y = 0!) */}
        {category === 'motorcycle' && (
          <>
            <WheelUnit radius={0.34} width={0.12} x={0} y={0.34} z={-0.72} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} spoked geo={geo} />
            <WheelUnit radius={0.34} width={0.14} x={0} y={0.34} z={0.72} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} spoked geo={geo} />
          </>
        )}
        {category === 'scooter' && (
          <>
            <WheelUnit radius={0.24} width={0.11} x={0} y={0.24} z={-0.62} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.24} width={0.12} x={0} y={0.24} z={0.62} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
          </>
        )}
        {category === 'auto' && (
          <>
            <WheelUnit radius={0.25} width={0.12} x={0} y={0.25} z={-0.96} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.25} width={0.13} x={-0.58} y={0.25} z={0.86} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.25} width={0.13} x={0.58} y={0.25} z={0.86} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
          </>
        )}
        {category === 'sedan' && (
          <>
            <WheelUnit radius={0.34} width={0.22} x={-0.82} y={0.34} z={-1.32} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.34} width={0.22} x={0.82} y={0.34} z={-1.32} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.34} width={0.22} x={-0.82} y={0.34} z={1.32} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.34} width={0.22} x={0.82} y={0.34} z={1.32} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
          </>
        )}
        {category === 'suv' && (
          <>
            <WheelUnit radius={0.42} width={0.26} x={-0.88} y={0.42} z={-1.42} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.42} width={0.26} x={0.88} y={0.42} z={-1.42} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.42} width={0.26} x={-0.88} y={0.42} z={1.4} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.42} width={0.26} x={0.88} y={0.42} z={1.4} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
          </>
        )}
        {category === 'jeep' && (
          <>
            <WheelUnit radius={0.4} width={0.25} x={-0.82} y={0.4} z={-1.24} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.4} width={0.25} x={0.82} y={0.4} z={-1.24} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.4} width={0.25} x={-0.82} y={0.4} z={1.22} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.4} width={0.25} x={0.82} y={0.4} z={1.22} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
          </>
        )}
        {category === 'pickup' && (
          <>
            <WheelUnit radius={0.4} width={0.25} x={-0.86} y={0.4} z={-1.48} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.4} width={0.25} x={0.86} y={0.4} z={-1.48} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.4} width={0.25} x={-0.86} y={0.4} z={1.46} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.4} width={0.25} x={0.86} y={0.4} z={1.46} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
          </>
        )}
        {category === 'truck' && (
          <>
            <WheelUnit radius={0.52} width={0.3} x={-1.02} y={0.52} z={-2.32} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.52} width={0.3} x={1.02} y={0.52} z={-2.32} isFront tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.52} width={0.34} x={-1.02} y={0.52} z={1.6} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.52} width={0.34} x={1.02} y={0.52} z={1.6} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.52} width={0.34} x={-1.02} y={0.52} z={2.72} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
            <WheelUnit radius={0.52} width={0.34} x={1.02} y={0.52} z={2.72} tireMat={mats.tire} rimMat={mats.rim} darkMat={mats.darkMetal} geo={geo} />
          </>
        )}
      </group>
    );
  }),
);
