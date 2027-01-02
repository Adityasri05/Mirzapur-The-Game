import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CharacterMesh, type CharacterAnimState } from '../actors/CharacterMesh';
import { VehicleMesh } from '../actors/VehicleMesh';
import {
  HUMAN_TOUR_CAST,
  resolveTourPoseMode,
  useHumanArtTour,
} from '../../systems/humanArtTour';
import type { VehicleDriverDescriptor } from '../../systems/vehicleOccupancy';

const STAGE_Y = 220;
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();

/**
 * Isolated neutral-daylight studio inspection stage for the F2 Human Art Tour.
 * Positioned safely above the city (y = 220) so gameplay, colliders, and saves remain untouched.
 */
export function HumanArtTourStage() {
  const tour = useHumanArtTour();
  const { camera } = useThree();
  const elapsedRef = useRef(0);

  const animRefs = useRef<Array<{ current: CharacterAnimState }>>(
    HUMAN_TOUR_CAST.map(() => ({
      current: { mode: 'idle', lod: 'full', speed: 0, seatHeight: 0.44 },
    })),
  );

  const plinthGeo = useMemo(() => new THREE.CylinderGeometry(4.2, 4.4, 0.16, 40), []);
  const plinthMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#c4bcb0', roughness: 0.85, metalness: 0.04 }),
    [],
  );
  const backdropGeo = useMemo(() => new THREE.CylinderGeometry(9.5, 9.5, 6.2, 32, 1, true, Math.PI * 0.45, Math.PI * 1.1), []);
  const backdropMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#6b7785', roughness: 0.92, side: THREE.BackSide }),
    [],
  );
  const stoolTopGeo = useMemo(() => new THREE.CylinderGeometry(0.24, 0.24, 0.05, 16), []);
  const stoolLegGeo = useMemo(() => new THREE.CylinderGeometry(0.025, 0.022, 0.44, 8), []);
  const stoolMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#6e492c', roughness: 0.78 }),
    [],
  );

  useEffect(() => {
    return () => {
      plinthGeo.dispose();
      plinthMat.dispose();
      backdropGeo.dispose();
      backdropMat.dispose();
      stoolTopGeo.dispose();
      stoolLegGeo.dispose();
      stoolMat.dispose();
    };
  }, [plinthGeo, plinthMat, backdropGeo, backdropMat, stoolTopGeo, stoolLegGeo, stoolMat]);

  useFrame((_, rawDelta) => {
    if (!tour.active) return;
    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += dt;

    const pose = resolveTourPoseMode(tour.view, elapsedRef.current);
    const speed = pose === 'walk' ? 1.48 : pose === 'run' ? 5.7 : 0;

    for (let i = 0; i < animRefs.current.length; i++) {
      const ref = animRefs.current[i].current;
      ref.mode = pose;
      ref.lod = 'full';
      ref.speed = speed;
      ref.seatHeight = 0.44;
    }

    const activeX = tour.showAllLineup ? 0 : (tour.castIndex - 2) * 1.2;
    const heightScale = HUMAN_TOUR_CAST[tour.castIndex]?.appearance.heightScale ?? 1.0;

    if (tour.view === 'face' && !tour.showAllLineup) {
      const eyeY = STAGE_Y + 1.62 * heightScale;
      _camGoal.set(activeX + 0.14, eyeY + 0.02, -0.78);
      _lookGoal.set(activeX, eyeY - 0.02, -0.02);
    } else if (tour.view === 'side_back' && !tour.showAllLineup) {
      _camGoal.set(activeX + 1.85, STAGE_Y + 1.28, 1.55);
      _lookGoal.set(activeX, STAGE_Y + 0.96, 0);
    } else if (tour.view === 'vehicle_ik') {
      const bike=['motorcycle','scooter','auto'].includes(tour.vehicle);
      _camGoal.set(bike?-1.95:-3.9, STAGE_Y + (bike?1.32:1.9), bike?-1.65:-3.4);
      _lookGoal.set(0, STAGE_Y + 0.85, 0);
    } else if (tour.showAllLineup) {
      _camGoal.set(0.0, STAGE_Y + 1.48, -5.1);
      _lookGoal.set(0.0, STAGE_Y + 0.96, 0);
    } else {
      _camGoal.set(activeX + 0.22, STAGE_Y + 1.24, -2.55);
      _lookGoal.set(activeX, STAGE_Y + 0.95, 0);
    }

    camera.position.lerp(_camGoal, 1 - Math.exp(-9 * dt));
    camera.lookAt(_lookGoal);
  });

  if (!tour.active) return null;

  const focusMember = HUMAN_TOUR_CAST[tour.castIndex] ?? HUMAN_TOUR_CAST[0];
  const bikeDriver: VehicleDriverDescriptor = {
    id: focusMember.id,
    shirtColor: focusMember.shirtColor,
    pantsColor: focusMember.pantsColor,
    skinColor: focusMember.skinColor,
    hairColor: focusMember.hairColor,
    accentColor: focusMember.accentColor,
    outfitStyle: focusMember.outfitStyle,
    appearance: {
      ...focusMember.appearance,
      headgear: tour.view === 'vehicle_ik' ? 'none' : focusMember.appearance.headgear,
    },
  };

  return (
    <group position={[0, STAGE_Y, 0]} name="human_art_tour_stage">
      {/* Neutral studio key, fill & rim lighting */}
      <hemisphereLight args={['#f5f7fa', '#8f877b', 1.15]} />
      <directionalLight position={[-3.2, 5.0, -4.2]} intensity={2.1} color="#fff7ea" />
      <directionalLight position={[3.5, 2.8, 3.0]} intensity={0.85} color="#cadcf5" />

      {/* Plinth & neutral cyclorama backdrop */}
      <mesh geometry={plinthGeo} material={plinthMat} position={[0, -0.08, 0]} receiveShadow />
      <mesh geometry={backdropGeo} material={backdropMat} position={[0, 2.9, 0]} />

      {tour.view === 'vehicle_ik' ? (
        <group position={[0, 0, 0]}>
          <VehicleMesh
            key={tour.vehicle} category={tour.vehicle}
            color="#9e2a22"
            accentColor="#d9a441"
            shadowsEnabled={false}
            showContactShadow
            driver={bikeDriver}
            showDriver
            driverLod="full"
          />
        </group>
      ) : (
        HUMAN_TOUR_CAST.map((member, idx) => {
          const visible = tour.showAllLineup || idx === tour.castIndex;
          if (!visible) return null;
          const x = (idx - 2) * 1.2;
          return (
            <group key={member.id} position={[x, 0, 0]}>
              {tour.view === 'sit' && (
                <group position={[0, 0, 0.04]}>
                  <mesh geometry={stoolTopGeo} material={stoolMat} position={[0, 0.42, 0]} />
                  <mesh geometry={stoolLegGeo} material={stoolMat} position={[-0.14, 0.21, -0.1]} />
                  <mesh geometry={stoolLegGeo} material={stoolMat} position={[0.14, 0.21, -0.1]} />
                  <mesh geometry={stoolLegGeo} material={stoolMat} position={[-0.14, 0.21, 0.1]} />
                  <mesh geometry={stoolLegGeo} material={stoolMat} position={[0.14, 0.21, 0.1]} />
                </group>
              )}
              <CharacterMesh playerCharacter={idx===0}
                shirtColor={member.shirtColor}
                pantsColor={member.pantsColor}
                skinColor={member.skinColor}
                hairColor={member.hairColor}
                accentColor={member.accentColor}
                outfitStyle={member.outfitStyle}
                appearance={member.appearance}
                mode="idle"
                seatHeight={0.44}
                lodTier="full"
                shadowsEnabled={false}
                showContactShadow
                animate
                animStateRef={animRefs.current[idx]}
                phaseOffset={idx * 0.9}
              />
            </group>
          );
        })
      )}
    </group>
  );
}

// Opt-in local renderer fixture. Two instances share the same base rig, with
// independent animation clocks and wardrobe. No simulation or save entities.
export function BazaarCastCheck(){
  if(location.hostname!=='127.0.0.1'||!new URLSearchParams(location.search).has('castPair'))return null;
  return <>{[1,2].map((i)=>{
    const person=HUMAN_TOUR_CAST[i];
    return <group key={person.id} position={[-5.9,0,6.7+i*.87]} rotation-y={-Math.PI/2}>
      <CharacterMesh {...person} shirtColor={i===1?'#873929':'#305872'} phaseOffset={i*1.32}
        mode={i===1?'talk':'idle'} lodTier="full" animate showContactShadow/>
    </group>;
  })}</>;
}
