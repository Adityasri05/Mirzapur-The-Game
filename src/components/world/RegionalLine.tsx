import {craftPose,hulls,gearIndices,gearLift,type Craft} from '../../world/transportBodies';
import {GROUPS_VEHICLE} from '../../engine/physicsGroups';
import type {RapierRigidBody} from '@react-three/rapier';
import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useFrame} from '@react-three/fiber';
import {CuboidCollider,RigidBody,type RapierCollider} from '@react-three/rapier';
import * as THREE from 'three';
import {getShopSignTexture} from '../../systems/textures';
import {accessRoads,crossingX,civicX,districtOffset,airportName,airportPoint,airportYaw,air,commuter,civic,houses,hubs,point,radius,service,transit as t,dwell,period} from '../../world/transit';
import {liveWorld} from '../../systems/liveWorld';
import {CharacterMesh} from '../actors/CharacterMesh';

type Block=[number,number,number,number,number,number,string,number?];
const steel='#374859',cream='#fff1ce',glass='#254252',red='#c54230',gold='#fcbb36';
function Blocks({data}:{data:Block[]}){
  const ref=useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(()=>{
    const mesh=ref.current!,obj=new THREE.Object3D();
    data.forEach(([x,y,z,w,h,d,c,a],i)=>{
      obj.position.set(x,y,z);obj.rotation.y=a||0;obj.scale.set(w,h,d);obj.updateMatrix();
      mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i,new THREE.Color(c));
    });
    mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
  },[data]);
  return <instancedMesh ref={ref} args={[undefined,undefined,data.length]}><boxGeometry/><meshStandardMaterial/></instancedMesh>
}
function Sign({title,line,x,y,z,flip=false}:{title:string;line:string;x:number;y:number;z:number;flip?:boolean}){
  const map=useMemo(()=>getShopSignTexture(title,line,'#102f42','#fff4cb','#ffc446'),[title,line]);
  return <mesh position={[x,y,z]} rotation-y={flip?Math.PI:0}><planeGeometry args={[10,2.2]}/><meshBasicMaterial map={map}/></mesh>
}
function Passenger({id,walk=false}:{id:number;walk?:boolean}){
  return <CharacterMesh outfitStyle={id%2?'salwar_kurta':'shirt'} appearance={{gender:id%2?'female':'male',ageGroup:id>3?'senior':'adult'}}
    shirtColor={['#509197','#a03445','#dc9033','#6f5a92'][id%4]} pantsColor="#343948" skinColor="#b47754" hairColor={id>3?'#bbbbad':'#211813'} mode={walk?'walk':'idle'} shadowsEnabled={false}/>
}
function Commuter({id,airport,hub}:{id:number;airport:boolean;hub:number}){
  const ref=useRef<THREE.Group>(null);
  useFrame(()=>{
    const g=ref.current!;
    const ride=commuter(t.time,airport,hub,id);
    g.visible=ride.visible;
    const f=ride.atGate;
    const lane=(id-1.5)*1.2+(ride.boarding?.3:-.3);
    const door=id<2?-6.7:6.7;
    g.position.set(airport?lane:THREE.MathUtils.lerp(lane,door,f),0,airport?50+25.5*f:17-14.85*f);
    g.rotation.y=airport===ride.boarding?0:Math.PI;
  });
  return <group ref={ref}><Passenger id={id} walk/></group>
}
function Hall({x,z,title,subtitle,color}:{x:number;z:number;title:string;subtitle:string;color:string}){
  const parts=useMemo(()=>{
    const b:Block[]=[[0,.02,0,32,.04,19,'#c3bcaa'],[0,6,0,34,.36,21,color],[0,5.65,0,32,.4,19,cream]];
    for(const s of [-1,1]){
      b.push([15.9*s,2.8,0,.25,5.6,19,cream],[15.72*s,3.2,0,.14,3,17,glass],
        [9.5*s,2.75,9.4,13,5.5,.24,cream],[9.5*s,2.75,-9.4,13,5.5,.24,cream],
        [9.5*s,3,9.56,11,2.6,.1,glass],[9.5*s,3,-9.56,11,2.6,.1,glass],
        [10*s,.6,0,8,1.2,1.2,color],[10*s,1.26,0,8.3,.15,1.4,cream],
        [10*s,1.65,0,1,.72,.15,steel]);
      for(let i=-3;i<=3;i++)b.push([15.54*s,3,i*2.6,.28,5.8,.18,color],[9.5*s+i*1.8,3,9.66,.12,3,.14,color]);
      for(let i=-1;i<=1;i++){
        b.push([s*9+i*2,.53,5,1.85,.18,.8,'#815339'],[9*s+i*2,.88,5.4,1.85,.88,.15,steel],
          [s*9+i*2,.25,5,.3,.5,.55,steel],[s*8,5.36,i*5,5,.08,.32,'#fffde4']);
      }
    }
    return b;
  },[color]);
  return <group position={[x,0,z]}>
    <Blocks data={parts}/>
    <RigidBody type="fixed" colliders={false}>
      {parts.map(([a,b,c,w,h,d],j)=>b>.1&&b<4&&h>.15?<CuboidCollider key={j} position={[a,b,c]} args={[w/2,h/2,d/2]}/>:null)}
    </RigidBody>
    <Sign title={title} line={subtitle} x={0} y={4.55} z={9.8}/>
    <Sign title={title} line={subtitle} x={0} y={4.55} z={-9.8} flip/>
    <group position={[9,0,-1.6]}><Passenger id={x?4:1}/></group>
  </group>
}
function Crossing({i}:{i:number}){
  const barriers=useRef<(RapierCollider|null)[]>([]);
  const arm=useRef<THREE.Group>(null),light=useRef<THREE.MeshBasicMaterial>(null);
  useFrame(()=>{
    const s=t.time%period;
    const here=service(t.time,0).stop===i;
    const closed=here?Math.min(1,Math.max(0,(s-dwell+4)/2),Math.max(0,(dwell+6-s)/2)):
      Math.min(1,Math.max(0,(s-period+7)/2),Math.max(0,(period-s)/1.6));
    for(const gate of barriers.current)if(gate?.isValid()&&gate.isEnabled()!==(closed>.82))gate.setEnabled(closed>.82);
    arm.current!.rotation.z=(1-closed)*1.48;
    light.current!.color.set(closed>.1?0xff2828:0x00dd88);
  });
  return <group position={[crossingX(i),0,0]}>
    <Blocks data={[[0,.09,9,9,.1,114,'#565961'],[-4,.9,-4,.36,1.8,.36,steel],[4,.9,4,.36,1.8,.36,steel]]}/>
    <RigidBody type="fixed" colliders={false}>{[-4,4].map((z,i)=><CuboidCollider key={i} ref={c=>{barriers.current[i]=c}} args={[4,.8,.14]} position={[0,.8,z]}/>)}</RigidBody>
    <group ref={arm} position={[-4,1.3,-4]}>
      <Blocks data={Array.from({length:12},(_,j)=>[j*.7,0,0,.71,.23,.22,j%2?cream:red])}/>
    </group>
    <mesh position={[-4,2,-4]}><sphereGeometry args={[.28]}/><meshBasicMaterial ref={light}/></mesh>
  </group>
}
function Hub({i}:{i:number}){
  const offset=districtOffset(i),p=point(i,0,offset),station=i%2===0;
  const stuff=useMemo(()=>{
    const b:Block[]=[[10,.04,-16,166,.06,9,"#51535b"],[0,.018,32,104,.025,59,'#a49888']];
    for(let j=-70;j<=90;j+=7)if(i!==1||Math.abs(j)>7)b.push([j,.09,-16,3,.02,.14,cream]);
    if(station){
      b.push([0,.07,5,68,.08,6,'#bbb6a7'],[0,.13,2.4,68,.035,.25,gold],[0,5,5,65,.22,7,'#1b5868']);
      for(let j=-30;j<=30;j+=6){
        b.push([j,2.5,7,.24,5,.24,steel],[j,4.8,5,.26,.3,6.7,cream],[j,4.54,5,2.65,.1,.19,'#fff3cb']);
        if(Math.abs(j)>=12)b.push([j,.58,5.9,3.3,.15,.7,'#b66b42'],[j,1,6.22,3.3,.79,.13,steel],
          [j-1,.32,6,.14,.6,.45,steel],[j+1,.32,6,.14,.6,.45,steel]);
      }
      for(let j=-33;j<33;j++)b.push([j,.13,3.05,.66,.025,.28,'#e6b14d']);
      for(const s of [-1,1])b.push([s*26,2.2,6.8,6,1.86,.22,'#e7bd38']);
    }
    if(station)b.push([0,.04,78,24,.08,24,steel],[-3,.1,78,1,.05,10,cream],[3,.1,78,1,.05,10,cream],[0,.1,78,6,.05,1,cream]);
    for(const h of houses)if(h.i===i){
      const x=h.x,z=h.z-offset;
      const color=['#d2aa76','#9cbfba','#f3d59d','#bd836b'][Math.abs(x)%4];
      b.push([x,2.5,z,13,5,12,color],[x,5.17,z,14,.34,13,cream],[x,1.5,z+6.05,1.8,3,.18,'#523528'],
        [x,3.4,z+6.6,4,.19,1.7,red],[x+3,6,z-3,2,1.6,2,steel]);
      for(const sign of [-1,1]){
        b.push([x+sign*4,2.4,z+6.1,3,2.3,.15,glass],[x+sign*4,2.4,z+6.2,.12,2.3,.13,cream],
          [x+sign*4,3.8,z+6.5,3.5,.16,1.3,cream]);
      }
    }
    return b;
  },[station,offset,i]);
  return <group position={[p.x,0,p.z]} rotation-y={i*Math.PI/2}>
    <Blocks data={stuff}/>{station&&<Crossing i={i}/>}
    <RigidBody type="fixed" colliders={false}>{houses.filter(h=>h.i===i).map(h=><CuboidCollider key={h.id} args={[6.5,2.5,6]} position={[h.x,2.5,h.z-offset]}/>)}</RigidBody>
    {station&&<Hall x={0} z={18} title={hubs[i]} subtitle="PLATFORM 1   •   T TO BOARD" color="#964531"/>}
    {station&&[-1,1].map(s=><Sign key={s} title={hubs[i]} line={'01   •   TO '+hubs[2-i]} x={s*23} y={2.7} z={6.55} flip/>)}
    <Hall x={civicX(i)} z={26} title={civic[i]} subtitle="PUBLIC RECEPTION" color={i%2?'#343f73':'#92532f'}/>
    {station&&<Hall x={0} z={46} title="Helicopter Terminal" subtitle="HELIPAD   •   T TO PILOT" color="#305875"/>}
    {station&&<Sign title={hubs[i]} line="T • TRAIN EVERY 2 MIN" x={0} y={3.5} z={3}/>}
    {station&&[0,1,2,3].map(j=><Commuter hub={i} key={j} id={j} airport={false}/>)}
  </group>
}
function Airport({i}:{i:number}){
  const p=airportPoint(i);
  const layout=useMemo(()=>{
    const b:Block[]=[
      [0,.02,78,510,.08,29,'#40434a'],[0,.018,48,120,.055,32,'#a3a29c'],
      [0,.026,22,128,.07,17,'#535960'],[0,.024,33,64,.06,7,'#d3caba'],
      [36,9,49,5,18,5,cream],[36,16,49,9,.7,9,steel],[36,18,49,8,3.6,8,glass],
      [36,20,49,10,.65,10,cream],[36,22,49,.24,4,.24,red],
      [0,4.1,32,39,.25,9,'#436075'],[0,.09,60,.18,.03,8,gold],
    ];
    for(let j=-245;j<=245;j+=10){
      b.push([j,.09,78,5,.02,.32,cream]);
      for(const s of [-1,1])b.push([j,.12,78+s*13.7,.28,.14,.28,cream]);
    }
    for(const s of [-1,1]){
      b.push([0,.08,78+s*13.2,502,.02,.16,cream],[0,.08,22+s*7.8,128,.02,.17,gold]);
      for(let n=0;n<5;n++)b.push([s*239,.09,78+s*(2+n*2),12,.03,1,cream],[-s*239,.09,78+s*(2+n*2),12,.03,1,cream]);
      for(let j=0;j<3;j++)b.push([s*(5+j*6),2,29,.28,4,.28,steel]);
      for(let j=0;j<7;j++)b.push([s*(24+j*4),.09,18,.12,.025,5,cream]);
      for(let j=-2;j<=2;j++)b.push([36+j*1.8,18,49+s*4.02,.13,3.6,.15,cream]);
    }
    for(let j=-5;j<=5;j++)b.push([j*.66,.09,22,.36,.02,15,cream]);
    for(let j=-60;j<=60;j+=6)if(Math.abs(j)>4)b.push([j,.085,22,3,.02,.18,cream]);
    return b;
  },[]);
  return <group position={[p.x,0,p.z]} rotation-y={airportYaw(i)}>
    <Blocks data={layout}/>
    <Hall x={0} z={46} title={airportName(i)} subtitle="DEPARTURES   •   GATE 1   •   T TO FLY" color="#305875"/>
    <Sign x={0} y={5.1} z={27} flip title={airportName(i)} line="PASSENGER DROP-OFF   /   DEPARTURES"/>
    <Sign x={0} y={3.5} z={55} flip title="GATE 1" line="T   •   MIRZAPUR SKY TOUR"/>
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider position={[36,9,49]} args={[2.5,9,2.5]}/>
      {[-17,-11,-5,5,11,17].map(x=><CuboidCollider key={x} args={[.14,2,.14]} position={[x,2,29]}/>)}
    </RigidBody>
    {[0,1,2,3].map(j=><Commuter hub={i} key={j} id={j} airport/>)}
  </group>
}
function Track({sector}:{sector:number}){
  const parts=useMemo(()=>{
    const b:Block[]=[];
    const step=2*Math.PI/1440;
    for(let j=0;j<60;j++){
      const a=(sector*60+j)*step;
      const put=(r:number,y:number,w:number,h:number,d:number,c:string)=>b.push([Math.sin(a)*r,y,Math.cos(a)*r,w,h,d,c,a]);
      if(sector===0&&j>7||sector===11&&j<53)continue;
      const span=radius*step+.025;
      put(radius,.04,span,.08,4.1,'#756d65');
      for(const side of [-1,1])put(radius+side*.78,.17,span,.14,.11,steel);
      if(j%8===0&&Math.abs(Math.sin(a)*radius)>65){
        put(radius-3.3,3.5,.18,7,.18,steel);
        put(radius-1.3,6.8,.16,.14,4.25,steel);
      }
      put(radius,6.55,span,.036,.036,'#3c3429');
      for(let k=0;k<5;k++){
        const angle=a+k*step/5;
        b.push([Math.sin(angle)*radius,.1,Math.cos(angle)*radius,.24,.08,2.6,'#513c32',angle]);
      }
      if(Math.abs(Math.cos(a)*radius+556)<44)put(radius,-.56,span,1.1,5.5,steel);
    }
    return b;
  },[sector]);
  return <Blocks data={parts}/>
}
function RailWheels(){
  const ref=useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(()=>{
    const m=new THREE.Matrix4().makeRotationX(Math.PI/2);
    let i=0;
    for(const car of [-16,0,16])for(const bogie of [-5.2,5.2])
      for(const axle of [-.94,.94])for(const side of [-1,1])
        ref.current!.setMatrixAt(i++,m.setPosition(car+bogie+axle,.49,side*1.19));
    ref.current!.instanceMatrix.needsUpdate=true;
  },[]);
  return <instancedMesh ref={ref} args={[undefined,undefined,24]}>
    <cylinderGeometry args={[.43,.43,.24,16]}/><meshStandardMaterial color="#343639" metalness={.5}/>
  </instancedMesh>
}
// Body and visuals share one interpolated transform, including take-off bank.
function Transport({kind,id,children}:{kind:Craft;id:number;children:React.ReactNode}){
  const rotorPhase=useRef(0),lastLift=useRef(0);
  const body=useRef<RapierRigidBody>(null),visual=useRef<THREE.Group>(null);
  const init=useMemo(()=>{
    const p=craftPose(kind,id);
    return {position:new THREE.Vector3(p.x,p.y,p.z),rotation:new THREE.Euler(p.pitch,p.yaw,p.bank,'YXZ')};
  },[kind,id]);
  const q=useMemo(()=>new THREE.Quaternion(),[]);
  const e=useMemo(()=>new THREE.Euler(),[]);
  useFrame((_,dt)=>{
    const rb=body.current;
    if(!rb?.isValid())return;
    const p=craftPose(kind,id);
    const d=(p.x-liveWorld.playerPos.x)**2+(p.z-liveWorld.playerPos.z)**2;
    visual.current!.visible=d<(kind==='rail'?420:500)**2;
    q.setFromEuler(e.set(p.pitch,p.yaw,p.bank,'YXZ'));
    const old=rb.translation();
    // Reset after a teleport instead of sweeping a collider across the city.
    if((old.x-p.x)**2+(old.z-p.z)**2+(old.y-p.y)**2>20**2){
      rb.setTranslation(p,true);rb.setRotation(q,true);
    }
    rb.setNextKinematicTranslation(p);
    rb.setNextKinematicRotation(q);
    if(kind==='air'){
      const lift=gearLift(p.y-.12);
      if(lift!==lastLift.current){
        for(const i of gearIndices){
          const [x,y,z]=hulls.air[i];
          rb.collider(i)?.setTranslationWrtParent({x,y:y+lift*1.85,z});
        }
        lastLift.current=lift;
      }
    }
    if(kind==='heli'){
      rotorPhase.current+=Math.min(dt,.1)*(t.ride==='heli'&&t.id===id?25:1);
      q.setFromEuler(e.set(0,rotorPhase.current,0));
      for(const i of [5,6])rb.collider(i)?.setRotationWrtParent(q);
    }
  });
  return <RigidBody ref={body} type="kinematicPosition" colliders={false} {...init}
    collisionGroups={GROUPS_VEHICLE} friction={.35} restitution={0}>
    {hulls[kind].map(([x,y,z,w,h,d],i)=><CuboidCollider key={i} position={[x,y,z]} args={[w/2,h/2,d/2]}/>)}
    <group ref={visual}>{children}</group>
  </RigidBody>;
}
function CoachDoors(){
  const left=useRef<THREE.Group>(null),right=useRef<THREE.Group>(null);
  const panels=useMemo(()=>[-1,1].map(dir=>{
    const out:Block[]=[];
    for(const x of [-16,0,16])for(const end of [-1,1]){
      const side=1; // Local +Z faces the platform at both termini.
      const u=x+end*6.7+dir*.32;
      out.push([u,1.94,side*1.66,.63,2.48,.05,'#899eaf'],
        [u,2.29,side*1.7,.44,.79,.04,glass],[u-dir*.22,1.47,side*1.71,.035,.35,.04,steel]);
    }
    return out;
  }),[]);
  useFrame(()=>{
    const phase=t.time%period;
    const f=THREE.MathUtils.smoothstep(Math.min(phase,dwell-phase),0,.95);
    left.current!.position.x=-.61*f;right.current!.position.x=.61*f;
  });
  return <><group ref={left}><Blocks data={panels[0]}/></group>
    <group ref={right}><Blocks data={panels[1]}/></group></>;
}
function Train({id}:{id:number}){
  const parts=useMemo(()=>{
    const b:Block[]=[];
    for(let car=-1;car<=1;car++){
      const x=car*16;
      b.push([x,1.95,0,15.65,2.85,3.1,car===1?red:'#254780'],[x,3.47,0,15.7,.22,3.2,'#bbc0bc'],[x,2.32,0,15.72,1.18,3.13,cream],
        [x,.57,0,13,.52,2.6,steel],[x,1.51,0,15.75,.14,3.17,gold]);
      for(const side of [-1,1]){
        for(let w=-4;w<=4;w++)b.push([x+w*1.26,2.35,side*1.58,1.04,.86,.08,glass]);
        for(const e of [-1,1])b.push([x+6.7*e,1.92,side*1.59,1.31,2.57,.1,'#192433'],
          [x+6.7*e,.58,side*1.66,1.48,.11,.36,steel],[x+6.7*e,.64,side*1.78,1.47,.04,.09,gold],[x+5.2*e,.5,side*.97,3,.74,.42,'#191d20']);
      }
    }
    for(const s of [-1,1]){
      for(let j=-3;j<=3;j++)b.push([s*8,1.97,j*.4,.41,2.66,.28,'#282d33']);
      b.push([s*24.03,2.95,0,.18,.29,1.5,steel],[s*24.14,2.95,0,.04,.12,.98,gold],
        [s*24.04,1.88,0,.14,.11,2.86,red]);
      b.push([23.9*s,2.35,0,.2,1.05,2.68,glass],[24.03*s,2.36,0,.08,1.09,.09,cream],
        [23.96*s,1.04,0,.19,.27,2.85,steel],[24*s,.59,0,.56,.26,.4,steel]);
      for(const side of [-1,1])b.push([24.08*s,1.49,side*.99,.16,.3,.32,'#fff9b1']);
    }
    for(const x of [-16,0,16]){
      b.push([x,3.76,0,3.65,.44,1.9,'#9fa1a3']);
      for(let j=-3;j<=3;j++)b.push([x+j*.39,4,0,.16,.04,1.41,steel]);
    }
    return b;
  },[]);
  return <Transport kind="rail" id={id}><Blocks data={parts}/><RailWheels/><CoachDoors/></Transport>
}
function Airfoils(){
  const [wing,fin]=useMemo(()=>{
    const outline=(points:number[][])=>new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
    return [outline([[-10.5,-3],[-10.5,-1.8],[-1,2.2],[1,2.2],[10.5,-1.8],[10.5,-3],[1,-2],[-1,-2]]),
      outline([[5,3],[8.2,6.7],[9.35,6.7],[9,2.55]])];
  },[]);
  const options=useMemo(()=>({depth:.22,bevelSize:.07,bevelThickness:.05,bevelSegments:2}),[]);
  return <>
    <mesh rotation-x={Math.PI/2} position-y={2.14}><extrudeGeometry args={[wing,options]}/><meshStandardMaterial color="#dddeda"/></mesh>
    <mesh rotation-y={Math.PI/2} position-x={-.11}><extrudeGeometry args={[fin,options]}/><meshStandardMaterial color={red}/></mesh>
  </>
}
function Aircraft({id,heli=false}:{id:number;heli?:boolean}){
  const rotor=useRef<THREE.Group>(null);
  const parts=useMemo(()=>{
    const b:Block[]=heli?[[0,2,-4,.5,.55,6,steel],[0,2.85,-6.7,.21,2.3,1,red],[0,3.55,0,.25,1,.25,steel]]:
      [[0,3,-8,8,.2,2.1,cream]];
    for(const s of [-1,1]){
      if(heli){
        b.push([s,.21,0,.17,.18,4.7,steel],[s,.65,0,.15,1,.19,steel],
          [s*1.27,2.18,.48,.13,.86,.95,glass],[s*1.23,2.19,-.66,.13,.78,.97,glass],
          [s*1.32,1.58,-.32,.11,.07,.3,steel],[s*1.24,1.51,.55,.14,.12,1.34,red],
          [s*.51,3.06,-.59,.55,.51,1.92,steel],[s*.51,3.07,-1.57,.37,.32,.08,'#181c22'],
          [s*.66,2.15,-5.5,1.4,.1,.7,red],[s*.99,.66,-1.26,.12,1,.12,steel]);
        for(let j=0;j<5;j++)b.push([s*.81,3.07,-1.1+j*.23,.05,.31,.09,'#141d22']);
      }
      else{
        for(let j=-6;j<=6;j++)b.push([s*1.61*Math.sqrt(1-j*j/100),2.8,j,.12,.45,.45,glass]);
        b.push([s*4.7,1.95,.14,.41,.6,1.65,steel],
          [s*10.46,2.93,-2.36,.19,.11,1.57,s<0?'#ed3a28':'#29b877'],
          [s*1.37,2.48,5.5,.16,1.73,.85,cream],[s*1.43,2.85,5.5,.13,.41,.36,glass],[s*10.36,2.41,-2.36,.18,1.02,1.55,red]);
      }
    }

    return b;
  },[heli]);
  const gear=useRef<THREE.Group>(null);
  const tail=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{
    if(!heli){
      const lift=gearLift(air(t.time,id).y);
      gear.current!.position.y=lift*1.85;
      gear.current!.visible=lift<1;
      return;
    }
    const spinning=t.ride==='heli'&&t.id===id;
    const speed=spinning?25:1;
    rotor.current!.rotation.y+=Math.min(dt,.1)*speed;
    tail.current!.rotation.x-=Math.min(dt,.1)*speed*3.5;
  });
  return <Transport kind={heli?'heli':'air'} id={id}>
    <Blocks data={parts}/>
    {!heli&&<><Airfoils/><group ref={gear}>
      <Blocks data={[[0,.73,6.25,.15,1.15,.15,steel],[-1.1,.67,0,.14,.88,.14,steel],[1.1,.67,0,.14,.88,.14,steel]]}/>
      {[-1,1].map(side=><group key={side}>
        <mesh position={[side*1.1,.33,0]} rotation-z={Math.PI/2}>
          <cylinderGeometry args={[.43,.43,.45,20]}/><meshStandardMaterial color="#191e23"/>
        </mesh>
        <mesh position={[side*.15,.21,6.25]} rotation-z={Math.PI/2}>
          <cylinderGeometry args={[.31,.31,.19,18]}/><meshStandardMaterial color="#202328"/>
        </mesh>
      </group>)}
    </group></>}
    <mesh position={[0,heli?1.95:2.55,0]} scale={heli?[1.35,1.35,2.63]:[1.66,1.65,10]}>
      <sphereGeometry args={[1,24,16]}/><meshStandardMaterial color={heli?gold:'#efece4'}/>
    </mesh>
    <mesh position={[0,heli?2.17:2.96,heli?1.38:8.1]} scale={heli?[1.22,1,1.49]:[1.07,.63,1.34]}>
      <sphereGeometry/><meshStandardMaterial color={glass} roughness={.2}/>
    </mesh>
    {!heli&&[-1,1].map(side=><group key={side} position={[side*4.7,1.28,.55]} rotation-x={Math.PI/2}>
      <mesh><cylinderGeometry args={[.85,.59,3.7,18]}/><meshStandardMaterial color="#a0abb6" metalness={.48} roughness={.32}/></mesh>
      <mesh position-y={1.86} rotation-x={Math.PI/2}><torusGeometry args={[.78,.083,8,32]}/><meshStandardMaterial color="#d5dadd" metalness={.65}/></mesh>
      <mesh position-y={1.9}><coneGeometry args={[.18,.42,16]}/><meshStandardMaterial color="#abb7be"/></mesh>
      <mesh position-y={1.86} rotation-x={-Math.PI/2}><circleGeometry args={[.71,18]}/><meshStandardMaterial color="#16212c"/></mesh>
    </group>)}
    {heli&&<group ref={rotor} position={[0,4,0]}><Blocks data={[[0,0,0,13,.08,.26,steel],[0,0,0,.26,.08,13,steel]]}/></group>}
    {heli&&<group ref={tail} position={[.24,2.83,-6.68]}>
      <Blocks data={[[0,0,0,.08,2,.14,steel],[0,0,0,.08,.14,2,steel],[0,.92,0,.1,.16,.15,gold],[0,-.92,0,.1,.16,.15,gold]]}/>
    </group>}
  </Transport>
}
function AccessRoads(){
  const data=useMemo(()=>{
    const b:Block[]=[];
    for(const [x,z,ex,ez,w] of accessRoads){
      const dx=ex-x,dz=ez-z,len=Math.hypot(dx,dz),a=Math.atan2(dx,dz);
      const paint=(along:number,side:number,y:number,width:number,h:number,d:number,c:string)=>{
        b.push([x+(along*dx+side*dz)/len,y,z+(along*dz-side*dx)/len,width,h,d,c,a]);
      };
      paint(len/2,0,.021,w,.046,len,'#555962');
      for(const s of [-1,1]){
        paint(len/2,s*(w*.5+.84),.054,1.66,.11,len,'#b3aa97');
        paint(len/2,s*(w*.5-.32),.057,.12,.018,len-8,cream);
        for(let j=18;j<len-10;j+=38){
          paint(j,s*(w*.5+.7),3,.15,6,.15,steel);
          paint(j,s*(w*.5+.11),6,1.35,.15,.32,cream);
        }
      }
      for(let j=7;j<len-5;j+=7)paint(j,0,.058,.16,.018,3.4,gold);
    }
    return b;
  },[]);
  return <><Blocks data={data}/>
    <Sign x={-52} y={3} z={710} title="Vindhya South" line="STATION ROAD   •   250 M" flip/>
    <Sign x={-32} y={3} z={-710} title="North Campus" line="STATION ROAD   •   250 M"/>
    <group position={[750,0,-11]} rotation-y={-Math.PI/2}><Sign x={0} y={3} z={0} title="Mirzapur Airport" line="DEPARTURES   •   250 M"/></group>
  </>;
}
export function RegionalLine(){
  const [area,setArea]=useState(-1);
  const current=useRef(-1);
  useFrame(()=>{
    const {x,z}=liveWorld.playerPos;
    const r=x*x+z*z;
    const a=r<530**2?-1:Math.round(Math.atan2(x,z)*12/Math.PI+24)%24;
    if(a!==current.current){current.current=a;setArea(a)}
  });
  if(area<0&&t.ride!=='air'&&t.ride!=='heli')return null;
  return <>
    <AccessRoads/>
    {area>=0&&[-2,-1,0,1].map(j=>{const k=(area+j+24)%24;return k===0||k>=11?<Track key={k} sector={k}/>:null})}
    {hubs.map((_,i)=><group key={i}>
      {area>=0&&Math.min(Math.abs(area-i*6),24-Math.abs(area-i*6))<=1&&<Hub i={i}/>}
      {area>=0&&i===1&&Math.abs(area-6)<=2&&<Airport i={i}/>}
      {i===0&&<Train id={0}/>}
      {i%2===0?<Aircraft heli id={i}/>:i===1?<Aircraft id={0}/>:null}
    </group>)}
  </>;
}
