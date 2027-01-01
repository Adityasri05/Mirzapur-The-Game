import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useFrame} from '@react-three/fiber';
import {CuboidCollider,RigidBody,type RapierCollider} from '@react-three/rapier';
import * as THREE from 'three';
import {getShopSignTexture} from '../../systems/textures';
import {approachRadius,airportName,airportPoint,airportYaw,air,commuter,civic,houses,hubs,point,radius,service,transit as t,dwell,period} from '../../world/transit';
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
    g.position.set((id-1.5)*1.2+(ride.boarding?.3:-.3),0,airport?50+26*f:17-15*f);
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
function Crossing(){
  const barriers=useRef<(RapierCollider|null)[]>([]);
  const arm=useRef<THREE.Group>(null),light=useRef<THREE.MeshBasicMaterial>(null);
  useFrame(()=>{
    const s=t.time%period;
    const closed=Math.min(1,Math.max(0,(s-dwell+4)/2),Math.max(0,(dwell+9-s)/2));
    for(const gate of barriers.current)if(gate?.isValid()&&gate.isEnabled()!==(closed>.82))gate.setEnabled(closed>.82);
    arm.current!.rotation.z=(1-closed)*1.48;
    light.current!.color.set(closed>.1?0xff2828:0x00dd88);
  });
  return <group position={[42,0,0]}>
    <Blocks data={[[0,.09,9,9,.1,114,'#565961'],[-4,.9,-4,.36,1.8,.36,steel],[4,.9,4,.36,1.8,.36,steel]]}/>
    <RigidBody type="fixed" colliders={false}>{[-4,4].map((z,i)=><CuboidCollider key={i} ref={c=>{barriers.current[i]=c}} args={[4,.8,.14]} position={[0,.8,z]}/>)}</RigidBody>
    <group ref={arm} position={[-4,1.3,-4]}>
      <Blocks data={Array.from({length:12},(_,j)=>[j*.7,0,0,.71,.23,.22,j%2?cream:red])}/>
    </group>
    <mesh position={[-4,2,-4]}><sphereGeometry args={[.28]}/><meshBasicMaterial ref={light}/></mesh>
  </group>
}
function Hub({i}:{i:number}){
  const p=point(i),airport=i%2===1;
  const stuff=useMemo(()=>{
    const b:Block[]=[[10,.04,-16,166,.06,9,"#51535b"],[0,.018,32,104,.025,59,'#a49888'],[0,.07,5,68,.08,6,'#bbb6a7'],[0,.13,2.4,68,.035,.25,gold],
      [0,5,5,65,.22,7,'#1b5868']];
    for(let j=-70;j<=90;j+=7)b.push([j,.09,-16,3,.02,.14,cream]);
    for(let j=-30;j<=30;j+=6)b.push([j,2.5,7,.24,5,.24,steel],[j,4.8,5,.26,.3,6.7,cream]);
    if(!airport)b.push([0,.04,78,24,.08,24,steel],[-3,.1,78,1,.05,10,cream],[3,.1,78,1,.05,10,cream],[0,.1,78,6,.05,1,cream]);
    for(const h of houses)if(h.i===i){
      const {x,z}=h;
      const color=['#d2aa76','#9cbfba','#f3d59d','#bd836b'][Math.abs(x)%4];
      b.push([x,2.5,z,13,5,12,color],[x,5.17,z,14,.34,13,cream],[x,1.5,z+6.05,1.8,3,.18,'#523528'],
        [x,3.4,z+6.6,4,.19,1.7,red],[x+3,6,z-3,2,1.6,2,steel]);
      for(const sign of [-1,1]){
        b.push([x+sign*4,2.4,z+6.1,3,2.3,.15,glass],[x+sign*4,2.4,z+6.2,.12,2.3,.13,cream],
          [x+sign*4,3.8,z+6.5,3.5,.16,1.3,cream]);
      }
    }
    return b;
  },[airport,i]);
  return <group position={[p.x,0,p.z]} rotation-y={i*Math.PI/2}>
    <Blocks data={stuff}/><Crossing/>
    <RigidBody type="fixed" colliders={false}>{houses.filter(h=>h.i===i).map(h=><CuboidCollider key={h.id} args={[6.5,2.5,6]} position={[h.x,2.5,h.z]}/>)}</RigidBody>
    <Hall x={0} z={18} title={hubs[i]} subtitle="PLATFORM 1   •   T TO BOARD" color="#964531"/>
    <Hall x={-38} z={26} title={civic[i]} subtitle="PUBLIC RECEPTION" color={i%2?'#343f73':'#92532f'}/>
    {!airport&&<Hall x={0} z={46} title="Helicopter Terminal" subtitle="HELIPAD   •   T TO PILOT" color="#305875"/>}
    {airport&&<Sign title={'←  '+airportName(i)} line="AIRPORT ROAD   •   1.1 KM" x={0} y={3.4} z={38} flip/>}
    <Sign title={hubs[i]} line="T • TRAIN EVERY MINUTE" x={0} y={3.5} z={3}/>
    {[0,1,2,3].map(j=><Commuter hub={i} key={j} id={j} airport={false}/>)}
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
    <Sign x={0} y={3.5} z={55} flip title="GATE 1" line={'T   •   '+airportName(4-i)}/>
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
      // Airport road runs parallel to the railway between each gate and
      // its nearest east/west station. Leave the terminal curb unobstructed.
      const n=(sector*60+j)%720;
      if(n>=190&&n<=367){
        const r=approachRadius;
        put(r,.065,6.52,.09,11,'#4c5257');
        if(n<365)put(r,.124,3.35,.016,.16,cream);
        for(const s of [-1,1]){
          if(n<365)put(r+s*5.1,.125,6.51,.016,.12,cream);
          if(Math.abs(Math.cos(a)*r+556)<40){
            put(r+s*5.4,.57,6.51,.9,.22,'#a8a6a0');
            if(s===1)put(r,-.5,6.54,1,11.25,steel);
          }
        }
      }
      put(radius,.04,6.32,.08,4.1,'#756d65');
      for(const side of [-1,1])put(radius+side*.78,.17,6.32,.14,.11,steel);
      for(let k=0;k<5;k++){
        const angle=a+k*step/5;
        b.push([Math.sin(angle)*radius,.1,Math.cos(angle)*radius,.24,.08,2.6,'#513c32',angle]);
      }
      if(Math.abs(Math.cos(a)*radius+556)<44)put(radius,-.56,6.36,1.1,5.5,steel);
    }
    return b;
  },[sector]);
  return <Blocks data={parts}/>
}
function Train({id}:{id:number}){
  const ref=useRef<THREE.Group>(null);
  const parts=useMemo(()=>{
    const b:Block[]=[];
    for(let car=-1;car<=1;car++){
      const x=car*16;
      b.push([x,1.95,0,15.65,2.85,3.1,car===1?red:'#254780'],[x,3.47,0,15.7,.22,3.2,'#bbc0bc'],[x,2.32,0,15.72,1.18,3.13,cream],
        [x,.57,0,13,.52,2.6,steel],[x,1.51,0,15.75,.14,3.17,gold]);
      for(const side of [-1,1]){
        for(let w=-4;w<=4;w++)b.push([x+w*1.26,2.35,side*1.58,1.04,.86,.08,glass]);
        for(const e of [-1,1])b.push([x+6.7*e,1.92,side*1.59,1.31,2.57,.1,'#778899'],[x+6.7*e,2.31,side*1.66,.75,.78,.1,glass],[x+5.2*e,.5,side*.97,3,.74,.42,'#191d20']);
      }
    }
    b.push([23.9,2.35,0,.2,1.05,2.68,glass],[24,1.3,0,.18,.26,2.22,'#fff9b1']);
    return b;
  },[]);
  useFrame(()=>{
    const v=service(t.time,id),g=ref.current!;
    g.position.set(v.x,0,v.z);g.rotation.y=v.index*Math.PI/2;
    g.visible=Math.hypot(v.x-liveWorld.playerPos.x,v.z-liveWorld.playerPos.z)<420;
  });
  return <group ref={ref}><Blocks data={parts}/></group>
}
function Aircraft({id,heli=false}:{id:number;heli?:boolean}){
  const ref=useRef<THREE.Group>(null),rotor=useRef<THREE.Group>(null);
  const parts=useMemo(()=>{
    const b:Block[]=heli?[[0,2,-4,.5,.55,6,steel],[0,2.85,-6.7,.21,2.3,1,red],[0,3.55,0,.25,1,.25,steel]]:
      [[0,2,0,21,.34,3.3,'#dddeda'],[0,3,-8,8,.2,2.1,cream],[0,4.4,-8,.32,4.6,2.6,red]];
    for(const s of [-1,1]){
      if(heli)b.push([s,.21,0,.17,.18,4.7,steel],[s,.65,0,.15,1,.19,steel]);
      else{
        for(let j=-6;j<=6;j++)b.push([s*1.55,2.8,j,.12,.45,.45,glass]);
        b.push([s*1.1,.44,0,.52,.85,1,'#191e25'],[s*10.36,2.41,0,.18,1.02,1.55,red]);
      }
    }
    return b;
  },[heli]);
  useFrame(()=>{
    const g=ref.current!;
    if(heli){
      const flying=t.ride==='heli'&&t.id===id;
      const p=flying?t:point(id,0,78);
      g.position.set(p.x,flying?t.height:.12,p.z);
      g.rotation.y=flying?t.heading:Math.PI;
      rotor.current!.rotation.y=t.time*(flying?25:1);
    }else{
      const v=air(t.time,id);
      g.position.set(v.x,v.y+.12,v.z);g.rotation.set(v.pitch,v.yaw,v.bank,'YXZ');
    }
    g.visible=g.position.distanceToSquared(liveWorld.playerPos as THREE.Vector3)<500**2;
  });
  return <group ref={ref}>
    <Blocks data={parts}/>
    <mesh position={[0,heli?1.95:2.55,0]} scale={heli?[1.35,1.35,2.63]:[1.66,1.65,10]}>
      <sphereGeometry args={[1,24,16]}/><meshStandardMaterial color={heli?gold:'#efece4'}/>
    </mesh>
    <mesh position={[0,heli?2.17:2.96,heli?1.38:8.1]} scale={heli?[1.22,1,1.49]:[1.07,.63,1.34]}>
      <sphereGeometry/><meshStandardMaterial color={glass} roughness={.2}/>
    </mesh>
    {!heli&&[-1,1].map(side=><group key={side} position={[side*4.7,1.28,.55]} rotation-x={Math.PI/2}>
      <mesh><cylinderGeometry args={[.85,.59,3.7,18]}/><meshStandardMaterial color="#a0abb6" metalness={.48} roughness={.32}/></mesh>
      <mesh position-y={1.86} rotation-x={-Math.PI/2}><circleGeometry args={[.71,18]}/><meshStandardMaterial color="#16212c"/></mesh>
    </group>)}
    {heli&&<group ref={rotor} position={[0,4,0]}><Blocks data={[[0,0,0,13,.08,.26,steel],[0,0,0,.26,.08,13,steel]]}/></group>}
  </group>
}
export function RegionalLine(){
  const [area,setArea]=useState(-1);
  const current=useRef(-1);
  useFrame(()=>{
    const {x,z}=liveWorld.playerPos;
    const r=x*x+z*z;
    const a=r<1000**2?-1:Math.round(Math.atan2(x,z)*12/Math.PI+24)%24;
    if(a!==current.current){current.current=a;setArea(a)}
  });
  if(area<0&&t.ride!=='air'&&t.ride!=='heli')return null;
  return <>
    {area>=0&&[-2,-1,0,1].map(j=>{const k=(area+j+24)%24;return <Track key={k} sector={k}/>})}
    {hubs.map((_,i)=><group key={i}>
      {area>=0&&Math.min(Math.abs(area-i*6),24-Math.abs(area-i*6))<=1&&<Hub i={i}/>}
      {area>=0&&i%2===1&&Math.abs(area-(i*6-3))<=1&&<Airport i={i}/>}
      <Train id={i}/>
      {i%2===0?<Aircraft heli id={i}/>:<Aircraft id={(i-1)/2}/>}
    </group>)}
  </>;
}
