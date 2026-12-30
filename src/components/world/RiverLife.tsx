import {useMemo,useRef} from 'react';
import * as THREE from 'three';
import {useFrame} from '@react-three/fiber';
import {liveWorld} from '../../systems/liveWorld';
import {useGameStore} from '../../store/useGameStore';
import {crocodilePatrol} from '../../world/fauna';
import {immersionAt} from '../../world/roadNetwork';

export function RiverLife(){
  const ref=useRef<THREE.InstancedMesh>(null);
  const body=useMemo(()=>new THREE.Object3D(),[]);
  const color=useMemo(()=>new THREE.Color(),[]);
  const time=useRef(0),bite=useRef(0);
  useFrame((_,delta)=>{
    const mesh=ref.current!,p=liveWorld.playerPos,game=useGameStore.getState();
    if(!mesh||game.phase!=='playing')return;
    const t=time.current+=Math.min(delta,.08);
    mesh.visible=Math.abs(p.z+556)<130;
    if(!mesh.visible)return;
    let count=0;
    function part(x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,tint:number){
      body.position.set(x,y,z);
      body.rotation.y=yaw;
      body.scale.set(w,h,d);
      body.updateMatrix();
      mesh.setMatrixAt(count,body.matrix);
      mesh.setColorAt(count++,color.setHex(tint));
    }
    // Only populate visible stretches. World-space indices preserve school positions on return.
    for(let i=Math.ceil((p.x-90)/9);i<=(p.x+90)/9;i++){
      const a=t*.32+i*19;
      for(let j=0;j<6;j++){
        const x=i*9+5*Math.sin(a)+j*.64,z=-556+21*Math.sin(i*2.4)+2*Math.cos(a)+1.5*Math.sin(j*5+i);
        const y=-.48+.22*Math.sin(a+j*3),yaw=Math.atan2(5*Math.cos(a),-2*Math.sin(a));
        const size=.18+.065*Math.cos(i+j);
        part(x,y,z,.06,.095,size,yaw,j%2?0xabc3ae:0x33585f);
        part(x-size*Math.sin(yaw),y,z-size*Math.cos(yaw),.025,.084,.082,yaw+.6*Math.sin(10*t+j),0xd7a65e);
      }
      // The entire patrol, including the tail, stays over 150m from the temple steps.
      const patrol=crocodilePatrol(i,t);
      if(!patrol)continue;
      const {x,z,yaw}=patrol,s=Math.sin(yaw),c=Math.cos(yaw);
      function hide(side:number,height:number,length:number,w:number,h:number,d:number,tint=0x445233){
        part(x+s*length+c*side,height,z+c*length-s*side,w,h,d,yaw,tint);
      }
      hide(0,-.117,0,.37,.235,1.04);
      hide(0,-.036,1,.26,.145,.52);
      hide(0,-.06,1.46,.18,.085,.31);
      for(const side of [-1,1]){
        hide(.16*side,.076,1.12,.051,.046,.055,0xd9a74a);
        for(let r=-3;r<=3;r++)hide(.1*side,.083-r*r*.01,r*.217,.062,.075,.12,0x34432b);
        for(const dir of [-1,1])hide(side*.35,-.21,dir*.56,.17,.07,.23);
      }
      for(let k=0;k<9;k++){
        const radius=.22-k*.021;
        hide(.052*k*Math.sin(t*3-k*.27),-.16,-.81-k*.16,radius,radius,.23);
      }
      if(t>bite.current&&!liveWorld.inVehicle&&Math.hypot(p.x-x-s,p.z-z-c)<1.6&&immersionAt(p.x,p.z)>.5){
        game.damagePlayer(14);bite.current=t+3;
        game.pushToast('Crocodile bite! Swim to shore.','danger');
      }
    }
    mesh.count=count;
    for(const attr of [mesh.instanceColor,mesh.instanceMatrix])if(attr){
      attr.clearUpdateRanges();attr.addUpdateRange(0,count*attr.itemSize);attr.needsUpdate=true;
    }
  });
  return <instancedMesh ref={ref} count={0} args={[undefined,undefined,384]} frustumCulled={false}>
    <sphereGeometry args={[1,10,6]}/><meshStandardMaterial roughness={.61}/>
  </instancedMesh>;
}
