import {registerVehicle} from '../../engine/fleetDraws';
import {useThree} from '@react-three/fiber';
import { beaconLens, vehicleTemplate } from '../../engine/vehicleTemplate';
import { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { VEHICLE_MODELS, VEHICLE_STEERING_LIMIT } from '../../data/vehicleModels';
import { VEHICLE_SPECS } from '../../data/vehicles';
import { useGameModel } from '../../engine/modelAssets';
import { getSharedStandardMaterial, isClearcoatEnabled, getSharedContactShadowMaterial, getSharedUnitGeo } from '../../engine/materialRegistry';
import { VehicleMesh as ProceduralVehicle, type VehicleMeshProps, type VehicleRigHandle } from './ProceduralVehicleMesh';
import { VehicleDriver, chooseCharacterAsset } from './CharacterMesh';
export type { VehicleMeshProps, VehicleRigHandle } from './ProceduralVehicleMesh';

const shadow = getSharedContactShadowMaterial(0.5);
const glazing = new THREE.MeshStandardMaterial({
  color: '#526b78', roughness: 0.12, metalness: 0.32, envMapIntensity: 1.35,
  transparent: true, opacity: 0.43, depthWrite: false, side: THREE.DoubleSide,
});
const deck = getSharedUnitGeo('box');
const beaconHousing = new THREE.MeshStandardMaterial({ color: '#283238', roughness: 0.6 });
const axle = new THREE.Vector3(1, 0, 0);
const steeringAxis = new THREE.Vector3(0, 1, 0);
const frontWheelName = /^(wheel_F[LR]?|tuk-tuk_wheel_f)$/i;
const wheelName = /^(wheel_[FMR][LR]?|tuk-tuk_wheel_(f|rl|rr))$/i;

// Chassis-local parts are shared by parked and mounted bikes. The base
// model retains its steering fork, wheel rig, rider targets and collider.
const pannier=new THREE.BoxGeometry(1,1,1,1,1,1);
const shield=new THREE.SphereGeometry(1,16,10,0,Math.PI);
const glassScreen=new THREE.MeshPhysicalMaterial({color:0x678b95,transparent:true,opacity:.48,roughness:.13,side:THREE.DoubleSide});
function BikeKit({id,color}:{id:string;color:string}){
  const style=Number(id.slice('gali_bike_'.length))%3;
  if(style===2)return null;
  const enamel=getSharedStandardMaterial({color,metalness:.51,roughness:.27});
  const steel=getSharedStandardMaterial({color:'#bec1b4',metalness:.84,roughness:.25});
  const black=getSharedStandardMaterial({color:'#26272b',roughness:.62});
  const oval=getSharedUnitGeo('sphere10');
  return <group rotation={[0,Math.PI,0]} dispose={null}>
    {style===0?<><mesh geometry={shield} position={[0,1.29,.61]} rotation={[.32,0,0]} scale={[.29,.365,.086]} material={glassScreen}/>
      <mesh geometry={oval} position={[0,1.045,.62]} scale={[.315,.18,.195]} material={enamel}/>
      {[-1,1].map(side=><group key={side} position={[side*.297,.615,-.706]}>
        <mesh geometry={pannier} scale={[.23,.345,.54]} material={black}/>
        <mesh geometry={pannier} position={[0,.17,0]} scale={[.24,.074,.55]} material={enamel}/>
        <mesh geometry={pannier} position={[side*.119,.022,0]} scale={[.012,.036,.46]} material={steel}/>
        <mesh geometry={oval} position={[0,.065,-.27]} scale={[.092,.035,.016]} material={getSharedStandardMaterial({color:'#b92717'})}/>
      </group>)}
    </>:<>
      <mesh geometry={oval} position={[0,.84,.83]} scale={[.122,.042,.34]} material={enamel}/>
      <mesh geometry={oval} position={[0,.85,-.746]} scale={[.175,.119,.281]} material={enamel}/>
      {[-1,1].map(side=><group key={side}>
        <mesh geometry={oval} position={[side*.335,1.115,.34]} scale={[.111,.065,.087]} material={enamel}/>
        <mesh geometry={oval} position={[side*.229,.46,-.453]} rotation={[.29,0,0]} scale={[.078,.08,.519]} material={steel}/>
        <mesh geometry={oval} position={[side*.238,.475,-.455]} rotation={[.29,0,0]} scale={[.081,.085,.348]} material={black}/>
      </group>)}
    </>}
  </group>;
}
function ImportedVehicle({ asset, bikeId, category, color, variant, rigRef, lightsOn = false, shadowsEnabled,
  driver, showDriver = true, lodTier, driverLod, showContactShadow = true }: VehicleMeshProps & {
  asset: GLTF;
  rigRef: Ref<VehicleRigHandle>;
}) {
  const world=useThree(state=>state.scene);
  const layout = VEHICLE_MODELS[category];
  const spec = VEHICLE_SPECS[category];
  const liveMotion = useRef({ speed: 0, steer: 0 });
  const bounce = useRef<THREE.Group>(null);
  const redBeacon = useRef<THREE.MeshStandardMaterial>(null);
  const blueBeacon = useRef<THREE.MeshStandardMaterial>(null);
  const rig = useMemo(() => {
    const scene = vehicleTemplate(asset.scene).clone(true);
    const replacements = new Map<THREE.Material, THREE.Material>();
    const lamps = new Set<THREE.MeshStandardMaterial>();
    const brakeLamps = new Set<THREE.MeshStandardMaterial>();
    const wheels: { node: THREE.Object3D; rest: THREE.Quaternion; steer: boolean }[] = [];
    const pivots: { node: THREE.Object3D; rest: THREE.Quaternion; column: boolean }[] = [];
    const steerableFront = Boolean(scene.getObjectByName('steer_FL') ||
      scene.getObjectByName('fork') || scene.getObjectByName('tuk-tuk_handlebar'));

    function customize(material: THREE.Material) {
      const cached = replacements.get(material);
      if (cached) return cached;
      if (!(material instanceof THREE.MeshStandardMaterial)) return material;
      const name = material.name;
      if (/^(glass(\.\d+)?|.*window_glass.*|screen)$/i.test(name)) return glazing;
      if(name==='beacon' && material instanceof THREE.MeshPhysicalMaterial &&
         material.transmission>0 && material.thickness===0)return beaconLens(material);
      const brake = /^(red|tail|lamp_red|light_rear)$/i.test(name);
      const headlight = /^(lamp(\.\d+)?|light_front)$/i.test(name);
      const paint = /^(paint|tuk-tuk_paint_x)$/i.test(name);
      if (!brake && !headlight && !paint) return material;
      const copy = paint && isClearcoatEnabled() && !(material instanceof THREE.MeshPhysicalMaterial)
        ? THREE.MeshStandardMaterial.prototype.copy.call(new THREE.MeshPhysicalMaterial(),material) as THREE.MeshPhysicalMaterial
        : material.clone();
      replacements.set(material, copy);
      if (paint) {
        copy.color.set(color);
        copy.metalness = .23;
        copy.roughness = .29;
        copy.envMapIntensity = 1.02;
        if (copy instanceof THREE.MeshPhysicalMaterial) {
          copy.defines = {STANDARD:'', PHYSICAL:''};
          copy.clearcoat = .85;
          copy.clearcoatRoughness = .16;
        }
      }
      if (brake) {
        copy.emissive.set('#db2119');
        brakeLamps.add(copy);
      }
      if (headlight) {
        copy.emissive.set('#fff0c5');
        lamps.add(copy);
      }
      return copy;
    }

    scene.traverse((node) => {
      if (wheelName.test(node.name)) {
        wheels.push({ node, rest: node.quaternion.clone(), steer: frontWheelName.test(node.name) &&
          (!steerableFront || category === 'auto') });
      }
      const column = /^(steering_wheel|steer_wheel|swivel_steering_wheel)$/i.test(node.name);
      if (column || /^(steer_F[LR]|fork|tuk-tuk_handlebar)$/i.test(node.name)) {
        pivots.push({ node, rest: node.quaternion.clone(), column });
      }
      if (!(node instanceof THREE.Mesh)) return;
      const materials: THREE.Material[] = Array.isArray(node.material) ? node.material : [node.material];
      if (category === 'truck' && materials.every((item) => /^(decal_|neon_)/i.test(item.name))) {
        node.visible = false;
      }
      const mapped = materials.map(customize);
      node.material = Array.isArray(node.material) ? mapped : mapped[0];
    });

    const stand = scene.getObjectByName('kickstand');
    const door = scene.getObjectByName('door_FL') ?? scene.getObjectByName('door_L');
    return { scene, wheels, pivots, replacements, lamps, brakeLamps, stand, standRest: stand?.quaternion.clone(),
      door, doorRest: door?.quaternion.clone() };
  }, [asset, category, color]);

  useEffect(() => () => {
    for (const material of rig.replacements.values()) material.dispose();
  }, [rig]);

  useEffect(() => {
    rig.scene.traverse((part) => {
      if (part instanceof THREE.Mesh) part.castShadow = Boolean(shadowsEnabled) && part.material !== glazing;
    });
    if (rig.stand && rig.standRest) {
      rig.stand.quaternion.copy(rig.standRest);
      if (driver) rig.stand.rotateX(-1.15);
    }
    for (const lamp of rig.lamps) lamp.emissiveIntensity = lightsOn ? 1.65 : 0;
    for (const lamp of rig.brakeLamps) lamp.emissiveIntensity = lightsOn ? 0.75 : 0;
  }, [rig, lightsOn, driver, shadowsEnabled]);

  useEffect(()=>registerVehicle(world,rig.scene,new Set(rig.replacements.values())),[world,rig,shadowsEnabled]);

  useImperativeHandle(rigRef, () => ({
    setState(speed, spin, steer, braking, headlightsOn, sirenPhase = 0, _accel = 0, _lean = 0, doorOpen = 0) {
      liveMotion.current.speed = speed;
      liveMotion.current.steer = THREE.MathUtils.clamp(steer / VEHICLE_STEERING_LIMIT, -1, 1);
      const steering = layout.mirrorCab ? -steer : steer;
      for (const pivot of rig.pivots) {
        pivot.node.quaternion.copy(pivot.rest);
        if (pivot.column) pivot.node.rotateZ(-steering * 2.6);
        else pivot.node.rotateOnAxis(steeringAxis, steering);
      }
      for (const wheel of rig.wheels) {
        wheel.node.quaternion.copy(wheel.rest);
        if (wheel.steer) wheel.node.rotateY(steering);
        wheel.node.rotateOnAxis(axle, spin % (2 * Math.PI));
      }
      if (rig.door && rig.doorRest) {
        rig.door.quaternion.copy(rig.doorRest);
        rig.door.rotateY(-THREE.MathUtils.clamp(doorOpen, 0, 1) * 0.94);
      }
      if (bounce.current) bounce.current.position.y = Math.abs(speed) > 0.4 ? Math.sin(spin * 2.2) * 0.009 : 0;
      for (const lamp of rig.lamps) lamp.emissiveIntensity = headlightsOn ? 1.65 : 0;
      for (const lamp of rig.brakeLamps) lamp.emissiveIntensity = braking ? 3 : headlightsOn ? 0.75 : 0;
      const pulse = sirenPhase > 0 && Math.sin(sirenPhase * 12) > 0;
      if (redBeacon.current) redBeacon.current.emissiveIntensity = sirenPhase > 0 && pulse ? 3.1 : 0.12;
      if (blueBeacon.current) blueBeacon.current.emissiveIntensity = sirenPhase > 0 && !pulse ? 3.1 : 0.12;
    },
  }), [layout.mirrorCab, rig]);

  return (
    <group>
      {showContactShadow && <mesh geometry={getSharedUnitGeo('plane')} material={shadow}
        position={[0, 0.046, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[spec.width + 0.7, spec.length + 0.6, 1]} />}
      <group ref={bounce}>
        {category==='motorcycle'&&bikeId?.startsWith('gali_bike_')&&<BikeKit id={bikeId} color={color}/>}
        <primitive object={rig.scene} rotation={[0, Math.PI, 0]}
          scale={[layout.scale[0] * (layout.mirrorCab ? -1 : 1), layout.scale[1], layout.scale[2]]} />
        {driver && showDriver && <VehicleDriver category={category} shirtColor={driver.shirtColor} appearance={driver.appearance} skinColor={driver.skinColor} pantsColor={driver.pantsColor}
          characterAsset={chooseCharacterAsset(driver, driverLod === 'full')}
          traffic={driverLod !== 'full' || lodTier === 'low'} motion={() => liveMotion.current} />}
        {variant === 'police' && category === 'jeep' && (
          <group position={[0, 1.91, 0.19]}>
            <mesh geometry={deck} material={beaconHousing} scale={[0.91, 0.065, 0.21]} />
            <mesh geometry={deck} position={[-0.245, 0.05, 0]} scale={[0.40, 0.085, 0.18]}>
              <meshStandardMaterial ref={redBeacon} color="#a52d28" emissive="#ed3629" emissiveIntensity={0.12} roughness={0.35} />
            </mesh>
            <mesh geometry={deck} position={[0.245, 0.05, 0]} scale={[0.40, 0.085, 0.18]}>
              <meshStandardMaterial ref={blueBeacon} color="#315ca2" emissive="#417cff" emissiveIntensity={0.12} roughness={0.35} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}

const WorkVehicle=forwardRef<VehicleRigHandle,VehicleMeshProps>(function WorkVehicle(props,ref){
  const loader=props.bikeId?.startsWith('extra_loader');
  const wheels=useRef<(THREE.Group|null)[]>([]);
  const motion=useRef({speed:0,steer:0});
  const lamps=useRef<THREE.Group>(null),stops=useRef<THREE.Group>(null);
  useImperativeHandle(ref,()=>({setState(speed,spin,steer,brake,lights){
    motion.current.speed=speed;motion.current.steer=steer;
    wheels.current.forEach((g,i)=>{if(g)g.rotation.set(spin,i<2?steer:0,0,'YXZ')});
    if(lamps.current)lamps.current.visible=lights;
    if(stops.current)stops.current.visible=brake;
  }}),[]);
  const paint=props.color,black='#22262a',silver='#b5bec1',yellow='#efae24';
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:string,angle=0)=>
    <mesh geometry={deck} material={getSharedStandardMaterial({color,roughness:.53,metalness:color===silver?.65:.14})}
      position={[x,y,z]} scale={[w,h,d]} rotation-x={angle} castShadow={props.shadowsEnabled}/>;
  const cab=loader?0:-2.32;
  return <group>
    {box(0,.78,0,1.86,.45,6.1,black)}
    {box(0,1.16,cab,2.02,.85,1.92,paint)}
    {box(0,2.85,cab,2.15,.18,2.07,paint)}
    <mesh geometry={deck} material={glazing} position={[0,2.15,cab]} scale={[1.9,1.2,1.82]}/>
    {[-1,1].map(s=><group key={s}>
      {box(.96*s,2.16,cab-.93,.12,1.34,.11,black)}
      {box(.96*s,2.16,cab+.93,.12,1.34,.11,black)}
      {box(s*.81,1.06,-3.13,.36,.19,.14,'#f8edcb')}
      {box(s*.83,.84,3.07,.29,.19,.09,'#bb2421')}
    </group>)}
    {loader?<group>
      {box(0,1.3,-1.68,1.35,.63,1.57,yellow)}
      {box(0,.54,-2.96,2.35,.86,.16,black,.28)}
      {box(0,.17,-3.27,2.35,.16,.79,black)}
      {[-1,1].map(s=><group key={s}>
        {box(s*.91,1.07,-1.84,.22,.28,2.58,yellow,-.38)}
        {box(s*.92,1.32,-1.76,.11,.12,1.83,silver,-.38)}
        {box(s*1.1,.52,-3.24,.13,.79,.71,black)}
      </group>)}
      {box(0,1.73,1.81,.38,.43,2.55,yellow,-.88)}
      {box(0,1.84,2.84,.29,.35,2.09,yellow,1.15)}
      {box(0,.8,3.11,.91,.72,.76,black,.38)}
      {box(0,3.04,0,.25,.23,.26,'#ff7300')}
    </group>:<group>
      <mesh geometry={getSharedUnitGeo('cyl16')} material={getSharedStandardMaterial({color:silver,metalness:.57,roughness:.34})}
        rotation-x={Math.PI/2} position={[0,1.84,1.05]} scale={[1.04,4.38,1.04]} castShadow={props.shadowsEnabled}/>
      {[-.84,1.03,2.89].map(z=><mesh key={z} geometry={getSharedUnitGeo('cyl16')}
        material={getSharedStandardMaterial({color:paint})} position={[0,1.84,z]} scale={[1.075,.17,1.075]} rotation-x={Math.PI/2}/>)}
      {box(0,2.95,1,.78,.17,.78,black)}
      {box(0,1.16,-3.34,1.2,.48,.1,black)}
      {[-1,1].map(s=><group key={s}>{box(.29*s,1.91,3.36,.055,2.13,.06,black)}</group>)}
      {[1,1.32,1.64,1.96,2.28,2.6,2.92].map(y=><group key={y}>{box(0,y,3.36,.56,.05,.06,black)}</group>)}
    </group>}
    {(loader?[-1.64,1.38]:[-2.26,1.72,2.85]).flatMap((z,i)=>[-1,1].map((s,j)=>{
      const r=loader?.69:.51;
      return <group key={i*2+j} ref={g=>{wheels.current[i*2+j]=g}} position={[s*.98,r,z]}>
        <mesh geometry={getSharedUnitGeo('cyl16')} material={getSharedStandardMaterial({color:'#141617'})} rotation-z={Math.PI/2} scale={[r,.42,r]}/>
        <mesh geometry={getSharedUnitGeo('cyl10')} material={getSharedStandardMaterial({color:loader?yellow:silver})} rotation-z={Math.PI/2} scale={[r*.54,.44,r*.54]}/>
        {box(.23*s,0,0,.025,.09,r*.76,black)}
      </group>
    }))}
    <group ref={lamps} visible={false}>{box(0,1.1,-3.47,1.9,.1,.08,'#fffbd7')}</group>
    <group ref={stops} visible={false}>{box(0,.77,3.48,1.8,.11,.08,'#ff2310')}</group>
    {props.driver&&props.showDriver!==false&&<group position={[0,0,cab+1.59]}>
      <VehicleDriver category="truck" shirtColor={props.driver.shirtColor} appearance={props.driver.appearance} skinColor={props.driver.skinColor} pantsColor={props.driver.pantsColor} characterAsset={chooseCharacterAsset(props.driver,props.driverLod==="full")} motion={()=>motion.current}/>
    </group>}
  </group>
});

export const VehicleMesh = memo(forwardRef<VehicleRigHandle, VehicleMeshProps>(function VehicleMesh(props, ref) {
  const asset = useGameModel(VEHICLE_MODELS[props.category].asset);
  const hasDriver = Boolean(props.driver && props.showDriver !== false);
  const driverAsset = useGameModel(props.driver ? chooseCharacterAsset(props.driver, props.driverLod === 'full') : 'crowd',
    hasDriver);
  if(props.category==='truck' && /^extra_(loader|tanker)_/.test(props.bikeId??''))return <WorkVehicle ref={ref} {...props}/>;
  if (asset && (!hasDriver || driverAsset)) return <ImportedVehicle key={props.category} asset={asset} {...props} rigRef={ref} />;
  return <ProceduralVehicle {...props} ref={ref} />;
}));
