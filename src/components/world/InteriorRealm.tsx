import {family} from '../../world/transit';
import {household} from '../../systems/household';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import {
  INTERIORS,
  getInteriorRoomAt,
  type InteriorId,
  type InteriorPropDef,
} from '../../data/interiors';
import { CharacterMesh } from '../actors/CharacterMesh';
import { useGameStore } from '../../store/useGameStore';
import { liveWorld } from '../../systems/liveWorld';
import { getShopSignTexture } from '../../systems/textures';

function HouseFixtures(){
  const meal=household(s=>s.meal);
  const water=useRef<THREE.Group>(null);
  const screen=useRef<THREE.MeshBasicMaterial>(null);
  useFrame(()=>{
    const {showerUntil,round,studied}=household.getState();
    const now=performance.now();
    if(water.current){
      water.current.visible=now<showerUntil;
      water.current.position.y=1.28-(now%120)/360;
    }
    if(screen.current)screen.current.color.set(!round?'#227399':now<round?'#bc3733':now<round+(studied?900:600)?'#35ff82':'#161d33');
  });
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:string)=>
    <mesh position={[x,y,z]}><boxGeometry args={[w,h,d]}/><meshStandardMaterial color={color}/></mesh>;
  const pan=(x:number,y:number,z:number,r:number,h:number,color:string)=>
    <mesh position={[x,y,z]}><cylinderGeometry args={[r,r*.87,h,24]}/><meshStandardMaterial color={color}/></mesh>;
  return <>
    {box(-4.83,1.09,.47,.085,.56,.1,'#272831')}
    {box(-4.83,1.43,.48,1.19,.72,.09,'#131722')}
    <mesh position={[-4.83,1.43,.53]}><planeGeometry args={[1.1,.63]}/><meshBasicMaterial ref={screen}/></mesh>
    {box(-4.83,.84,.9,.81,.06,.28,'#252730')}
    {box(-4.22,.85,.91,.13,.08,.2,'#454853')}
    {[-1,1].map(i=><group key={i} position={[-3.37,.86,.74]} rotation={[0,0,i*.09]}>
      {box(.19*i,0,0,.38,.065,.52,'#fff2cf')}
      {[0,1,2,3].map(j=><mesh key={j} position={[i*.19,.034,j*.07-.14]}><boxGeometry args={[.24,.005,.009]}/><meshBasicMaterial color="#483932"/></mesh>)}
    </group>)}
    {box(1.4,.94,-4.33,1.38,.09,.73,'#161d23')}
    {[1.05,1.76].map(x=><group key={x}>{pan(x,1,-4.33,.27,.06,'#515359')}{pan(x,1.14,-4.33,.24,.24,'#a0a6a4')}{pan(x,1.27,-4.33,.21,.03,x<1.4?'#df9125':'#f2e3ca')}</group>)}
    {box(2.79,.94,-4.33,.88,.07,.63,'#a2aeb2')}
    {box(2.79,.98,-4.33,.73,.02,.51,'#556978')}
    {[1,2,3].map(x=><group key={x}>{box(x,2.28,-4.64,.96,.87,.47,'#905431')}{box(x+.34,2.16,-4.38,.04,.23,.06,'#e7ba63')}</group>)}
    {meal&&<>{pan(3.33,.89,2.91,.38,.07,'#eee6da')}{pan(3.3,.96,2.91,.19,.1,'#faf4dc')}{pan(3.54,.96,2.91,.11,.12,'#dc8e28')}</>}
    {box(4.78,1.5,-4.86,2.24,3,.06,'#95babe')}
    {pan(4.8,1.57,-4.74,.037,1.87,'#b9bdbf')}
    {box(4.8,2.5,-4.25,.063,.07,1,'#ccd2d4')}
    {pan(4.8,2.44,-3.8,.26,.08,'#808f96')}
    <group ref={water} visible={false}>
      {Array.from({length:17},(_,i)=><mesh key={i} position={[Math.sin(i*4)*.17,0,Math.cos(i*4)*.17-3.8]}>
        <cylinderGeometry args={[.006,.016,2.27,5]}/><meshBasicMaterial transparent opacity={.6} color="#b5edff"/>
      </mesh>)}
    </group>
    {pan(5.51,.9,-1.13,.31,.21,'#f7f8fc')}
    {box(5.85,1.76,-1.13,.05,1.03,.92,'#a8cddb')}
    {box(4.75,.025,-3.73,1.93,.04,1.94,'#dfebe9')}
    {pan(4.22,.05,-4.38,.09,.015,'#353d41')}
  </>;
}

function HomeDetails(){
  const fan=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{if(fan.current)fan.current.rotation.y+=Math.min(dt,.08)*5.4});
  return <>
    <group position={[0,3.09,2.32]}>
      <mesh position={[0,.24,0]}><cylinderGeometry args={[.035,.035,.55,10]}/><meshStandardMaterial color="#4b372b"/></mesh>
      <group ref={fan}>
        <mesh><cylinderGeometry args={[.17,.14,.18,16]}/><meshStandardMaterial color="#765438"/></mesh>
        {[0,1,2].map(i=><group key={i} rotation={[0,i*2*Math.PI/3,0]}>
          <mesh position={[.61,0,0]} rotation={[.12,0,0]}><boxGeometry args={[.96,.035,.18]}/><meshStandardMaterial color="#644030"/></mesh>
        </group>)}
      </group>
    </group>
    {[-1,1].map(s=><group key={s} position={[s*5.86,1.98,2.24]} rotation={[0,-s*Math.PI/2,0]}>
      <mesh><boxGeometry args={[2.28,1.69,.085]}/><meshStandardMaterial color="#a5c4db" emissive="#6e807e"/></mesh>
      {[-1,0,1].map(i=><mesh key={i} position={[i*1.15,0,.066]}><boxGeometry args={[.082,1.88,.14]}/><meshStandardMaterial color="#623e26"/></mesh>)}
      {[-1,1].map(i=><mesh key={i} position={[0,i*.88,.06]}><boxGeometry args={[2.56,.12,.23]}/><meshStandardMaterial color="#674735"/></mesh>)}
      {[-1,1].map(i=><group key={i}>{[0,1,2,3].map(j=><mesh key={j} position={[i*(1+j*.11),-.25,.19+.045*(j%2)]}><cylinderGeometry args={[.075,.103,2.46,9]}/><meshStandardMaterial color="#ae7446"/></mesh>)}</group>)}
    </group>)}
  </>;
}
function InteriorPropMesh({ prop }: { prop: InteriorPropDef }) {
  const { x, y = 0, z, w, h, d, color, accent, kind, rotY = 0 } = prop;

  if(kind==='bed')return <group position={[x,0,z]}>
    <mesh position={[0,h*.36,0]} castShadow><boxGeometry args={[w,h*.72,d]}/><meshStandardMaterial color={color}/></mesh>
    <mesh position={[0,.67,-d/2]}><boxGeometry args={[w,1.34,.12]}/><meshStandardMaterial color={color}/></mesh>
    <mesh position={[0,h,0]} receiveShadow><boxGeometry args={[w-.07,.31,d-.08]}/><meshStandardMaterial color="#fff2ce"/></mesh>
    <mesh position={[0,h+.11,.43]}><boxGeometry args={[w,.16,d-.95]}/><meshStandardMaterial color={accent}/></mesh>
    {[-1,1].map(i=><mesh key={i} position={[i*.55,h+.24,-1.09]} scale={[.56,.15,.35]}><sphereGeometry args={[1,16,10]}/><meshStandardMaterial color="#f6edd6"/></mesh>)}
  </group>;
  if (kind === 'rug') {
    return (
      <group position={[x, 0.025, z]} rotation={[0, rotY, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color={color} roughness={0.96} />
        </mesh>
        {accent && (
          <mesh position={[0, 0.015, 0]}>
            <boxGeometry args={[w * 0.86, h, d * 0.86]} />
            <meshStandardMaterial color={accent} roughness={0.9} />
          </mesh>
        )}
      </group>
    );
  }

  if (kind === 'desk' || kind === 'table' || kind === 'counter') {
    return (
      <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
        <mesh position={[0, h - 0.08, 0]} castShadow receiveShadow>
          <boxGeometry args={[w, 0.16, d]} />
          <meshStandardMaterial color={color} roughness={0.62} />
        </mesh>
        {kind === 'counter' ? (
          <mesh position={[0, h * 0.45, 0]} receiveShadow>
            <boxGeometry args={[w - 0.16, h * 0.9, d - 0.16]} />
            <meshStandardMaterial color={accent ?? color} roughness={0.82} />
          </mesh>
        ) : (
          [
            [-w * 0.42, -d * 0.4],
            [w * 0.42, -d * 0.4],
            [-w * 0.42, d * 0.4],
            [w * 0.42, d * 0.4],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, (h - 0.1) * 0.5, lz]}>
              <boxGeometry args={[0.14, h - 0.1, 0.14]} />
              <meshStandardMaterial color={accent ?? '#3b2416'} roughness={0.78} />
            </mesh>
          ))
        )}
      </group>
    );
  }

  if (kind === 'bars') {
    const count = Math.max(4, Math.floor(w / 0.55));
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, h - 0.12, 0]}>
          <boxGeometry args={[w, 0.24, 0.22]} />
          <meshStandardMaterial color={color} metalness={0.82} roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.12, 0]}>
          <boxGeometry args={[w, 0.24, 0.22]} />
          <meshStandardMaterial color={color} metalness={0.82} roughness={0.38} />
        </mesh>
        {Array.from({ length: count }).map((_, i) => {
          const bx = -w * 0.48 + (i / (count - 1)) * w * 0.96;
          return (
            <mesh key={i} position={[bx, h * 0.5, 0]}>
              <cylinderGeometry args={[0.04, 0.04, h, 6]} />
              <meshStandardMaterial color={color} metalness={0.85} roughness={0.35} />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (kind === 'tandoor') {
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, h * 0.5, 0]}>
          <cylinderGeometry args={[w * 0.46, w * 0.5, h, 10]} />
          <meshStandardMaterial color={color} roughness={0.9} />
        </mesh>
        <mesh position={[0, h + 0.02, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
          <circleGeometry args={[w * 0.3, 12]} />
          <meshStandardMaterial
            color="#ff8c3a"
            emissive={accent ?? '#ff5e1a'}
            emissiveIntensity={2.0}
          />
        </mesh>
      </group>
    );
  }

  if (kind === 'drum' || kind === 'tyre_stack') {
    return (
      <mesh position={[x, h * 0.5, z]}>
        <cylinderGeometry args={[w * 0.5, w * 0.5, h, 10]} />
        <meshStandardMaterial
          color={color}
          roughness={kind === 'drum' ? 0.48 : 0.92}
          metalness={kind === 'drum' ? 0.52 : 0.05}
        />
      </mesh>
    );
  }

  if (kind === 'plant') {
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, 0.32, 0]}>
          <cylinderGeometry args={[0.3, 0.22, 0.64, 8]} />
          <meshStandardMaterial color={accent ?? '#8c4c2f'} roughness={0.88} />
        </mesh>
        <mesh position={[0, 1.05, 0]}>
          <dodecahedronGeometry args={[0.52, 0]} />
          <meshStandardMaterial color={color} roughness={0.85} />
        </mesh>
      </group>
    );
  }

  if (kind === 'lift_frame') {
    return (
      <group position={[x, 0, z]}>
        {[
          [-w * 0.48, -d * 0.32],
          [w * 0.48, -d * 0.32],
          [-w * 0.48, d * 0.32],
          [w * 0.48, d * 0.32],
        ].map(([px, pz], i) => (
          <mesh key={i} position={[px, h * 0.5, pz]}>
            <boxGeometry args={[0.24, h, 0.24]} />
            <meshStandardMaterial color={color} metalness={0.55} roughness={0.42} />
          </mesh>
        ))}
        <mesh position={[0, 0.16, 0]}>
          <boxGeometry args={[w * 0.92, 0.18, d * 0.9]} />
          <meshStandardMaterial color={accent ?? '#303438'} metalness={0.6} roughness={0.48} />
        </mesh>
      </group>
    );
  }

  if (kind === 'statue') {
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, 0.45, 0]}>
          <boxGeometry args={[w, 0.9, d]} />
          <meshStandardMaterial color={accent ?? '#5a3d28'} roughness={0.78} />
        </mesh>
        <mesh position={[0, 1.45, 0]}>
          <cylinderGeometry args={[0.28, 0.36, 1.1, 8]} />
          <meshStandardMaterial color={color} metalness={0.88} roughness={0.22} />
        </mesh>
      </group>
    );
  }

  if (kind === 'painting') {
    return (
      <group position={[x, y, z]} rotation={[0, rotY, 0]}>
        <mesh>
          <boxGeometry args={[w + 0.18, h + 0.18, d]} />
          <meshStandardMaterial color={accent ?? '#d9a441'} metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.04]}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color={color} roughness={0.72} />
        </mesh>
      </group>
    );
  }

  if (kind === 'sofa') {
    return (
      <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
        <mesh position={[0, 0.36, 0]}>
          <boxGeometry args={[w, 0.46, d]} />
          <meshStandardMaterial color={color} roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.72, -d * 0.34]}>
          <boxGeometry args={[w, 0.62, d * 0.3]} />
          <meshStandardMaterial color={color} roughness={0.88} />
        </mesh>
      </group>
    );
  }

  return (
    <mesh position={[x, y + h * 0.5, z]} rotation={[0, rotY, 0]} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial
        color={color}
        roughness={kind === 'safe' ? 0.38 : 0.8}
        metalness={kind === 'safe' ? 0.75 : 0.08}
      />
    </mesh>
  );
}

/**
 * Renders the currently active multi-room interior at world origin with full Rapier
 * walls/floor/ceiling, warm indoor lighting, exit door beacon, and interior NPCs.
 */
export function InteriorRealm({ interiorId }: { interiorId: InteriorId }) {
  const def = INTERIORS[interiorId];
  const exitSignTex = useMemo(
    () => getShopSignTexture('EXIT', 'Press E to leave', '#241816', '#f7ecd6', '#d9a441'),
    [],
  );

  // Track active room name cleanly without spamming React
  useFrame(() => {
    const room = getInteriorRoomAt(interiorId, liveWorld.playerPos.x, liveWorld.playerPos.z);
    useGameStore.getState().setActiveRoomLabel(room.label);
  });

  useEffect(() => {
    return () => {
      useGameStore.getState().setActiveRoomLabel(null);
    };
  }, []);

  return (
    <group name={`interior_${interiorId}`}>
      <color attach="background" args={['#14110f']} />
      <fog attach="fog" args={['#1c1714', 18, 48]} />
      <hemisphereLight args={['#fff0d4', '#4a3d30', 0.65]} />

      {/* Room-specific warm lighting */}
      {def.rooms.map((r) => (
        <group key={r.id}>
          <mesh
            position={[(r.minX + r.maxX) * 0.5, 0.01, (r.minZ + r.maxZ) * 0.5]}
            rotation={[-Math.PI * 0.5, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[r.maxX - r.minX, r.maxZ - r.minZ]} />
            <meshStandardMaterial color={r.floorColor} roughness={0.86} />
          </mesh>
          <pointLight
            position={[r.lightPos.x, r.lightPos.y, r.lightPos.z]}
            color={r.lightColor}
            intensity={r.lightIntensity}
            distance={20}
            decay={2}
          />
          {/* Ceiling light fixture */}
          <mesh position={[r.lightPos.x, def.height - 0.12, r.lightPos.z]}>
            <boxGeometry args={[1.1, 0.12, 0.4]} />
            <meshStandardMaterial
              color="#fff4d6"
              emissive={r.lightColor}
              emissiveIntensity={2.0}
            />
          </mesh>
        </group>
      ))}

      {/* Ceiling slab */}
      <mesh position={[0, def.height, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
        <planeGeometry args={[def.width + 0.6, def.depth + 0.6]} />
        <meshStandardMaterial color={def.ceilingColor} roughness={0.95} />
      </mesh>

      {/* Solid Rapier floor + walls + solid furniture colliders */}
      <RigidBody type="fixed" colliders={false} friction={1.0}>
        <CuboidCollider args={[def.width * 0.6, 1.0, def.depth * 0.6]} position={[0, -1.0, 0]} />
        {def.walls.map((w) => (
          <CuboidCollider
            key={w.id}
            args={[w.w * 0.5, w.h * 0.5, w.d * 0.5]}
            position={[w.x, w.h * 0.5, w.z]}
          />
        ))}
        {def.props
          .filter((p) => p.solid)
          .map((p) => (
            <CuboidCollider
              key={`col_${p.id}`}
              args={[p.w * 0.5, p.h * 0.5, p.d * 0.5]}
              position={[p.x, (p.y ?? 0) + p.h * 0.5, p.z]}
            />
          ))}
      </RigidBody>

      {/* Visual interior walls with baseboard trim */}
      {def.walls.map((w) => (
        <group key={w.id} position={[w.x, 0, w.z]}>
          <mesh position={[0, w.h * 0.5, 0]} receiveShadow>
            <boxGeometry args={[w.w, w.h, w.d]} />
            <meshStandardMaterial color={w.color} roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <boxGeometry args={[w.w + 0.04, 0.28, w.d + 0.04]} />
            <meshStandardMaterial color={def.trimColor} roughness={0.82} />
          </mesh>
        </group>
      ))}

      {/* Exit door visual + warm amber floor beacon */}
      <group position={[def.exitDoorPos.x, 0, def.exitDoorPos.z]}>
        <mesh position={[0, 1.35, 0.35]}>
          <boxGeometry args={[2.1, 2.7, 0.18]} />
          <meshStandardMaterial color="#3c261b" roughness={0.72} />
        </mesh>
        <mesh position={[0, 3.05, 0.3]} rotation={[0, Math.PI, 0]}>
          <boxGeometry args={[2.3, 0.62, 0.12]} />
          <meshStandardMaterial map={exitSignTex} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.03, -0.35]} rotation={[-Math.PI * 0.5, 0, 0]}>
          <ringGeometry args={[0.75, 1.05, 24]} />
          <meshBasicMaterial color="#e5a93c" transparent opacity={0.72} />
        </mesh>
      </group>

      {(interiorId==="indigo_home"||interiorId==="courtyard_home")&&<Residents mirror={interiorId==="indigo_home"}/>}
      {interiorId.endsWith('_home')&&<HomeDetails/>}
      {interiorId==='player_home'&&<HouseFixtures/>}
      {/* Furnished props */}
      {def.props.map((p) => (
        <InteriorPropMesh key={p.id} prop={p} />
      ))}

      {/* Interior NPCs (interactable with [E] via PlayerController) */}
      {def.npcs.map((npc) => {
        const defaultMode =
          npc.id === 'int_gr_mech' || npc.id === 'int_dh_owner' ? 'work' : 'idle';
        return (
          <group key={npc.id} position={[npc.x, 0, npc.z]} rotation={[0, npc.rotY, 0]}>
            <CharacterMesh
              shirtColor={npc.shirtColor}
              pantsColor={npc.pantsColor}
              skinColor="#c69168"
              hairColor="#1c1917"
              outfitStyle={npc.outfitStyle}
              appearance={npc.appearance}
              mode={defaultMode}
              shadowsEnabled={false}
            />
          </group>
        );
      })}
    </group>
  );
}
function Residents({mirror}:{mirror:boolean}){
  const door=useGameStore(s=>s.returnExteriorPos);
  const hour=useGameStore(s=>Math.floor(s.gameClock.hour));
  if(!door)return null;
  const f=family(door.x,door.z),off=hour<f.start||hour>=f.end;
  const side=mirror?-1:1;
  return <>
    {f.baby&&(off||f.elder)&&<group position={[-4*side,.63,-2.9]}>
      <mesh scale={[.27,.17,.42]}><sphereGeometry/><meshStandardMaterial color="#e9b990"/></mesh>
      <mesh position={[0,.04,.36]}><sphereGeometry args={[.155]}/><meshStandardMaterial color="#af7751"/></mesh>
      <mesh position={[0,.07,-.09]} scale={[.29,.19,.38]}><sphereGeometry/><meshStandardMaterial color="#89b8b1"/></mesh>
    </group>}
    {[off,off,f.elder,f.child&&(hour<8||hour>=14)].map((present,i)=>present&&
      <group key={i} position={[[2,-2,-1.9,1.5][i]*side,0,[-3,2.7,1,3.7][i]]} rotation-y={i===0?Math.PI:side*(i===3?-1:1)} scale={i===3?.68:1}>
        <CharacterMesh shirtColor={['#288380','#dfa753','#89557e','#d15942'][i]} pantsColor="#313c43"
          skinColor="#b77b53" hairColor={i===2?'#bbb9b2':'#251d18'} mode={i===0?'work':'idle'}
          appearance={{gender:i===0||i===2&&f.child?'female':'male',ageGroup:i===2?'senior':i===3?'young':'adult',hasGlasses:i===2}}
          outfitStyle={i===0?'sari':i===2?'kurta':'shirt'} shadowsEnabled={false}/>
      </group>)}
  </>;
}
