import {SKYLINE_SILHOUETTES} from '../../systems/environmentArt';
import {ROAD_LINES,isPointOnRoad} from '../../world/roadNetwork';
import {onRegionalBridge} from '../../world/transit';
import {Undergrowth} from './Undergrowth';
import {memo,useState,useEffect,useLayoutEffect,useMemo,useRef} from 'react';
import * as THREE from 'three';
import {RigidBody,CuboidCollider,TrimeshCollider} from '@react-three/rapier';
import {useFrame} from '@react-three/fiber';
import {GROUPS_WORLD} from '../../engine/physicsGroups';
import {forest,hills,ghatX,type Stamp} from '../../world/outerWorld';
import {getGrassLawnTexture,getShopSignTexture,getAsphaltTexture} from '../../systems/textures';
import {liveWorld} from '../../systems/liveWorld';
import {Wildlife} from './Wildlife';

// Both meshes use local coordinates: ridge is in XZ, lawn rotates XY to XZ.
function riverCut(axis:'y'|'z'){
  return (shader:THREE.WebGLProgramParametersWithUniforms)=>{
    shader.vertexShader='varying float bankZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n bankZ='+(axis==='y'?'-position.y':'position.z')+';');
    shader.fragmentShader='varying float bankZ;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\n if(abs(bankZ+556.)<28.) discard;');
  };
}
const forms={
  bark:new THREE.CylinderGeometry(.58,1,1,5),
  distant:new THREE.OctahedronGeometry(1),
  shrub:new THREE.IcosahedronGeometry(1,0),
  crown:new THREE.IcosahedronGeometry(1,0),
  shadow:new THREE.CircleGeometry(1,7).rotateX(-Math.PI/2),
  box:new THREE.BoxGeometry(),
  pillar:new THREE.CylinderGeometry(1,1,1,12),
  dome:new THREE.SphereGeometry(1,16,10),
  spire:new THREE.CylinderGeometry(.14,1,1,12),
  flag:new THREE.ConeGeometry(1,1,3).rotateZ(-Math.PI/2)
};
const stone=new THREE.MeshStandardMaterial({roughness:.84});
const foliage=new THREE.MeshLambertMaterial();
const point=forms.crown.attributes.position;
for(let i=0;i<point.count;i++){
  const x=point.getX(i),y=point.getY(i),z=point.getZ(i);
  const k=1+.145*Math.sin(14*x+19*y-8*z);
  point.setXYZ(i,x*k,y*k,z*k);
}
forms.crown.computeVertexNormals();
const shade=new THREE.MeshBasicMaterial({transparent:true,opacity:.34,depthWrite:false});
function Batch({kind,rows}:{kind:keyof typeof forms;rows:Stamp[]}){
  const ref=useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(()=>{
    const node=ref.current!,obj=new THREE.Object3D(),color=new THREE.Color();
    rows.forEach(([x,y,z,w,h,d,c,a],i)=>{
      obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.y=a??0;obj.updateMatrix();
      node.setMatrixAt(i,obj.matrix);node.setColorAt(i,color.set(c));
    });
    node.instanceMatrix.needsUpdate=true;
    if(node.instanceColor)node.instanceColor.needsUpdate=true;
    node.computeBoundingSphere();
  },[rows]);
  return <instancedMesh ref={ref} args={[forms[kind],kind==='shadow'?shade:kind==='bark'||kind==='crown'||kind==='shrub'||kind==='distant'?foliage:stone,rows.length]} receiveShadow={kind==='box'}/>;
}

const sand='#cc8850',cream='#f7d293',red='#9e4030',gold='#eeae37';
function architecture(){
  const box:Stamp[]=[],pillar:Stamp[]=[],dome:Stamp[]=[],spire:Stamp[]=[],flag:Stamp[]=[];
  // Paved landings link the terrace to the Kashi Marg shoulder.
  for(const x of [-44,11,66]){
    box.push([x,.012,-468,6,.024,8.2,'#be9069']);
    for(let i=0;i<8;i++)box.push([x,.026,-471.8+i,6,.006,.04,'#886248']);
  }
  // Ghats ascend from the river to a broad processional terrace.
  for(let i=0;i<16;i++){
    const height=.11*(i+1);
    for(let j=-9;j<10;j++){
      box.push([j*10+(i%2?2:0),height+.003,-527.55+i*.9,.035,.009,.89,'#885332']);
    }
    box.push([0,height/2,-527.55+i*.9,200,height,.91,i<2?'#926344':i%3? sand:'#dfa76b']);
    box.push([0,height-.04,-527.97+i*.9,200,.045,.05,'#825037']);
  }
  box.push([0,.88,-499.8,200,1.76,27.6,'#d9a373']);
  for(let i=0;i<16;i++)box.push([0,.055*(16-i),-485.55+i*.9,200,.11*(16-i),.91,sand]);
  for(let i=-4;i<=4;i++){
    const x=i*22,k=i===0?1.65:i%2?.84:1.08,z=-498;
    const tint=[red,'#eaa346','#aa5235','#f0bb64'][Math.abs(i)%4];
    const base=1.76;
    box.push([x,base+3*k,z,9*k,6*k,8*k,tint]);
    for(let j=0;j<4;j++)box.push([x,base+(5.85+j*.32)*k,z,(11-j*.6)*k,.31*k,(10-j*.6)*k,j%2?tint:cream]);
    for(const sign of [-1,1]){
      for(let m=0;m<4;m++){
        box.push([x+sign*(2+m*.63)*k,base+3*k,z+4.05*k,.22*k,5.4*k,.22*k,cream]);
      }
      box.push([x+sign*2.8*k,base+2.86*k,z-4.06*k,1.6*k,2.65*k,.13,'#6b311b']);
      dome.push([x+sign*2.8*k,base+4.14*k,z-4.07*k,.8*k,.8*k,.1,'#6b311b']);
      for(let j=0;j<3;j++){
        const px=x+sign*(1.6+j*1.38)*k;
        pillar.push([px,base+2.8*k,z-5*k,.22*k,5.6*k,.22*k,cream]);
        for(const h of [.4,5.36])box.push([px,base+h*k,z-5*k,.74*k,.74*k,.74*k,cream]);
      }
      spire.push([x+sign*3.5*k,base+9*k,z,1.25*k,4*k,1.25*k,cream]);
      dome.push([x+sign*3.5*k,base+11*k,z,.38*k,.48*k,.38*k,gold]);
    }
    box.push([x,base+5.7*k,z-5*k,10.5*k,.4*k,2.6*k,cream]);
    box.push([x,base+1.92*k,z-4.03*k,2.6*k,3.84*k,.12,'#40241b']);
    dome.push([x,base+3.84*k,z-4.04*k,1.3*k,1.28*k,.09,'#40241b']);
    spire.push([x,base+13*k,z,3.65*k,12*k,3.65*k,tint]);
    for(let j=0;j<10;j++){
      const r=(3.84-j*.31)*k;
      pillar.push([x,base+(7.2+j*1.22)*k,z,r,.22*k,r,cream]);
    }
    dome.push([x,base+19*k,z,.96*k,.64*k,.96*k,gold]);
    pillar.push([x,base+20.2*k,z,.06,3.3*k,.06,gold]);
    flag.push([x+1.12*k,base+21.25*k,z,.68*k,2.3*k,.075,'#ff551c']);
  }
  for(let i=-9;i<=9;i++){
    const x=i*10;
    pillar.push([x,3.22,-512,.095,3,.095,'#54342a']);
    dome.push([x,4.78,-512,1.82,.48,1.82,i%2?'#df5f24':cream]);
    box.push([x,2,-512,2.1,.48,1.28,red]);
    // Rows of brass lamps and marigold offerings on the lower landings.
    for(const level of [2,7,12]){
      const xLamp=x+Math.sin(i*level)*2,zLamp=-527.55+level*.9;
      pillar.push([xLamp,.11*(level+1)+.11,zLamp,.13,.22,.13,'#ad6a21']);
      for(const dir of [-1,1])dome.push([xLamp+.23*dir,.11*(level+1)+.06,zLamp,.135,.077,.12,dir<0?'#ffab0b':'#fa6317']);
    }
    if(i%3===0){
      for(const dir of [-1,1])for(let j=0;j<5;j++){
        const w=1.7-j*.31;
        box.push([x,.25+j*.055,-534+dir*(2.73+.265*j),w,.45,.29,'#944324']);
      }
      for(const side of [-1,1])box.push([x+side*.79,.27,-534,.22,.55,5.2,'#77452b']);
      box.push([x,.16,-534,1.55,.26,5.2,'#c88743']);
      for(let n=-1;n<=1;n++)box.push([x,.52,-534+n*1.7,1.7,.1,.41,'#ebac56']);
    }
  }
  return {box,pillar,dome,spire,flag};
}

// All dimensions in metres. Keep approach markings clear of the river road
// junction. One instanced batch per crossing, independent of chunk boundaries.
function Crossing({x,width}:{x:number;width:number}){
  const rows=useMemo(()=>{
    const boxes:Stamp[]=[];
    for(let i=-5;i<=5;i++)boxes.push([x,.085,-556+i*5,.14,.009,2.7,'#f6db94']);
    for(const side of [-1,1]){
      const rail=x+side*(width/2+.25);
      boxes.push([x+side*(width/2-.32),.086,-556,.11,.009,56,'#e1ded1']);
      boxes.push([rail,1.39,-556,.46,.08,56,'#c6bfb0']);
      boxes.push([rail,.23,-556,.46,.32,56,'#b4ab95']);
      for(let i=0;i<28;i++){
        boxes.push([rail,.42,-583+i*2,.46,.29,1.99,i%2?'#343234':'#dfb045']);
        if(i%2===0)boxes.push([rail,1,-583+i*2,.47,.14,.24,'#f4dd96']);
      }
      for(const end of [-1,1])for(let i=0;i<4;i++)
        boxes.push([x+side*width*.25,.087,-556+end*(28.5+i*1.15),width*.37,.008,.16,'#ece4c8']);
    }
    return boxes;
  },[x,width]);
  return <Batch kind="box" rows={rows}/>;
}

function RiverMargin({x,side}:{x:number;side:number}){
  const parts=useMemo(()=>{
    const bank:Stamp[]=[],reeds:Stamp[]=[];
    for(let i=0;i<160;i++){
      const px=x+i*3, z=-556+side*28;
      if(Math.abs(px-300)<11 || Math.abs(px+180)<11 || (side>0 && Math.abs(px-ghatX)<106) ||
        isPointOnRoad(px,z+side*1.7,2) || onRegionalBridge(px,z))continue;
      const f=.5+.5*Math.sin(i*83+x);
      bank.push([px,.005,z+side*.95,3.01,.035,1.9,f>.45?'#927452':'#977856']);
      bank.push([px,.012,z+side*.18,3.01,.038,.36,'#694f38']);
      if(f<.48)continue;
      for(let j=0;j<5;j++){
        const h=.16+.32*Math.abs(Math.sin(i+j*53));
        reeds.push([px+Math.sin(i+j*3),h*.5,z+side*(.45+f+j*.1),.1,h,.09,
          j%2?'#798238':'#56622b',i+j]);
      }
    }
    return {bank,reeds};
  },[x,side]);
  return <><Batch kind="box" rows={parts.bank}/><Batch kind="spire" rows={parts.reeds}/></>;
}
const banks=Array.from({length:4},(_,i)=>i*480-960);

function Ghat(){
  const parts=useMemo(architecture,[]);
  const approach=useMemo(()=>getAsphaltTexture(14,1),[]);
  const label=useMemo(()=>getShopSignTexture('GANGA GHAT','KASHI MARG  •  MIRZAPUR','#882815','#ffe7a2'),[]);
  return <group position={[ghatX,0,0]}>
    <mesh rotation={[-Math.PI/2,0,0]} position={[19.5,.021,-460]}>
      <planeGeometry args={[169,8]}/><meshStandardMaterial map={approach}/>
    </mesh>
    {Object.entries(parts).map(([kind,rows])=><Batch key={kind} kind={kind as keyof typeof forms} rows={rows}/>)}
    <mesh position={[0,9,-491.32]}><planeGeometry args={[13,2.5]}/><meshStandardMaterial map={label}/></mesh>
    <RigidBody type="fixed" colliders={false} collisionGroups={GROUPS_WORLD}>
      {[-90,-60,-30,0,30,60,90].map(x=><CuboidCollider key={'boat'+x} position={[x,.24,-534]} args={[.9,.48,3.6]}/>)}
      <CuboidCollider args={[100,.88,13.8]} position={[0,.88,-499.8]}/>
      {[-1,1].map(s=><CuboidCollider key={s} args={[100,.2,7.31]} rotation={[s*.1216,0,0]} position={[0,.68,-499.8+s*21]}/>)}
      {Array.from({length:9},(_,j)=>{
        const i=j-4,k=i===0?1.65:i%2?.84:1.08;
        return <CuboidCollider key={j} args={[4.5*k,3*k,4*k]} position={[i*22,1.76+3*k,-498]}/>;
      })}
    </RigidBody>
  </group>;
}

// Stream only nearby trunks into Rapier. Rendering uses the same seeded positions.
function Trunks({sectors}:{sectors:ReturnType<typeof forest>}){
  const index=useMemo(()=>{
    const grid=new Map<string,Stamp[]>();
    for(const tile of sectors) for(const row of tile.trunks){
      const key=Math.floor(row[0]/36)+','+Math.floor(row[2]/36);
      const rows=grid.get(key)??[];rows.push(row);grid.set(key,rows);
    }
    return grid;
  },[sectors]);
  const [cell,setCell]=useState('');
  useFrame(()=>{
    const p=liveWorld.playerPos;
    const key=Math.hypot(p.x,p.z)<770?'':Math.floor(p.x/36)+','+Math.floor(p.z/36);
    if(key!==cell)setCell(key);
  });
  if(!cell)return null;
  const [cx,cz]=cell.split(',').map(Number);
  const rows:Stamp[]=[];
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)rows.push(...(index.get((cx+dx)+','+(cz+dz))??[]));
  return <RigidBody type="fixed" colliders={false} collisionGroups={GROUPS_WORLD}>
    {rows.map(([x,y,z,w,h])=><CuboidCollider key={x} args={[w*.78,h/2,w*.78]} position={[x,y,z]}/>)}
  </RigidBody>;
}

function Grove({sector,index}:{sector:ReturnType<typeof forest>[number];index:number}){
  const near=useRef<THREE.Group>(null), far=useRef<THREE.Group>(null);
  const angle=(index+.5)*Math.PI/16;
  const cx=Math.sin(angle)*1360,cz=Math.cos(angle)*1360;
  // One silhouette per tree at long range. Reuse the exact tree coordinates
  // so the skyline stays in place when the player approaches the sector.
  const distant=useMemo(()=>sector.trunks.map(([x,y,z,,h],i):Stamp=>
    [x,y+h*.56,z,h*.45,h*.63,h*.45,i%2?'#42642b':'#345627']),[sector]);
  useFrame(()=>{
    const p=liveWorld.playerPos;
    const close=(p.x-cx)**2+(p.z-cz)**2<625**2;
    if(near.current)near.current.visible=close;
    if(far.current)far.current.visible=!close;
  });
  return <>
    <group ref={far}><Batch kind="distant" rows={distant}/></group>
    <group ref={near}>
      <Batch kind="crown" rows={sector.leaves}/><Batch kind="shrub" rows={sector.understory}/>
      <Batch kind="bark" rows={sector.trunks}/><Batch kind="shadow" rows={sector.shade}/>
    </group>
  </>;
}

export const OuterWorld=memo(function OuterWorld(){
  const sectors=useMemo(forest,[]);
  const ridge=useMemo(hills,[]);
  const grass=useMemo(()=>getGrassLawnTexture(105,105),[]);
  const indices=useMemo(()=>new Uint32Array(ridge.index!.array),[ridge]);
  useEffect(()=>()=>ridge.dispose(),[ridge]);
  return <>
    <mesh geometry={ridge}><meshLambertMaterial vertexColors customProgramCacheKey={()=>'ridge'} onBeforeCompile={riverCut('z')}/></mesh>
    <RigidBody type="fixed" colliders={false} collisionGroups={GROUPS_WORLD}>
      {SKYLINE_SILHOUETTES.map(s=><CuboidCollider key={s.id}
        position={[s.x,s.height/2,s.z]} rotation={[0,s.yaw,0]}
        args={[s.width/2,s.height/2,s.depth/2]}/>)}
      <TrimeshCollider args={[ridge.attributes.position.array as Float32Array,indices]}/>
    </RigidBody>
    <mesh position={[0,-.035,0]} rotation={[-Math.PI/2,0,0]} receiveShadow>
      <circleGeometry args={[1720,160]}/><meshStandardMaterial color="#859862" map={grass} customProgramCacheKey={()=>'meadow'} onBeforeCompile={riverCut('y')}/>
    </mesh>
    <Undergrowth sectors={sectors}/>
    {sectors.map((sector,index)=><Grove key={index} sector={sector} index={index}/>)}
    <Trunks sectors={sectors}/>
    {ROAD_LINES.filter(r=>r.bridgeSpan).map(r=><Crossing key={r.id} x={r.coord} width={r.width}/>)}
    {banks.map(x=><group key={x}><RiverMargin x={x} side={1}/><RiverMargin x={x} side={-1}/></group>)}
    <Ghat/>
    <Wildlife/>
  </>;
});
