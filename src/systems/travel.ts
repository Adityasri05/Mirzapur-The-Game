import {Camera,Group} from 'three';
import type {RapierRigidBody} from '@react-three/rapier';
import {boardingWait,airportPoint,airportName,airportYaw,air,service,point,transit as t,hubs,period} from '../world/transit';
import {liveWorld as world} from './liveWorld';
import {inputManager as keys} from './input';
import {useGameStore} from '../store/useGameStore';

function arrive(i:number,z:number){
  const flight=t.ride==='air';
  const pos={...(flight?airportPoint:point)(i,0,z),y:0};
  t.ride='';
  Object.assign(world.playerPos,pos);
  world.pendingPlayerTeleport={pos,yaw:flight?airportYaw(i):i*Math.PI/2};
  useGameStore.getState().pushToast('Arrived • '+(flight?airportName(i):hubs[i]),'gold');
}
export function travelStep(dt:number,body:RapierRigidBody,camera:Camera,model:Group|null){
  const s=useGameStore.getState();
  const running=s.phase==='playing'&&!s.mapOpen&&!s.journalOpen;
  if(running)t.time+=dt;
  if(s.activeInteriorId||s.inVehicle||world.pendingPlayerTeleport||s.phase==='dead'||s.phase==='title'){
    t.ride='';t.waiting=-1;
  }
  if(model&&model.userData.riding&&!t.ride){
    model.visible=!s.inVehicle&&s.cameraMode!=="first-person";
    model.userData.riding=false;
  }
  if(!t.ride&&running&&!s.activeInteriorId&&!s.inVehicle&&(keys.consumePress('KeyT')||t.waiting>=0)){
    const p=world.playerPos;
    const waiting=t.waiting; t.waiting=-1;
    for(let i=0;i<4;i++){
      if(i===3)continue;
      const distance=(z:number)=>{const q=(z!==8&&i%2?airportPoint:point)(i,0,z);return Math.hypot(q.x-p.x,q.z-p.z)};
      const airport=!!(i%2);
      const rail=!airport&&distance(8)<10;
      if(!rail&&distance(78)>12&&distance(56)>9)continue;
      if(waiting>=0&&waiting!==i+(rail?0:4))break;
      const wait=boardingWait(t.time,rail?i:null);
      t.origin=i;
      if(!rail&&!airport){
        t.ride='heli'; t.id=i;t.heading=i*Math.PI/2+Math.PI;
        Object.assign(t,point(i,0,78),{height:0,speed:0});
        s.pushToast('Space rise • Shift descend • W/S fly • A/D turn • T land on a helipad','gold');
      }else if(wait>0){
        t.waiting=i+(rail?0:4);
        if(waiting<0)s.pushToast('Next departure boards in '+wait+'s • Stay here to board','info');
      }else{
        t.ride=rail?'rail':'air';
        t.id=0;t.departure=Math.floor(t.time/period);
        s.pushToast('Next stop • '+(rail?hubs[2-i]:'Scenic flight • return to Mirzapur'),'gold');
      }
      break;
    }
  }
  if(!t.ride)return false;
  if(model){model.visible=false;model.userData.riding=true}
  body.setGravityScale(0,true);
  body.setTranslation({x:0,y:-25,z:0},true);
  body.setLinvel({x:0,y:0,z:0},true);
  keys.consumeMouseDelta();
  if(t.ride==='heli'){
    if(running){
      const axis=(a:string,b:string)=>Number(keys.isHeld(a))-Number(keys.isHeld(b));
      t.heading+=axis('KeyA','KeyD')*dt*1.35;
      t.height=Math.max(0,Math.min(160,t.height+axis('Space','ShiftLeft')*dt*16));
      t.speed+=(axis('KeyW','KeyS')*55-t.speed)*dt*2;
      const x=t.x+Math.sin(t.heading)*t.speed*dt,z=t.z+Math.cos(t.heading)*t.speed*dt;
      const near=[0,2].find(i=>{const p=point(i,0,78);return Math.hypot(x-p.x,z-p.z)<10});
      if(near===undefined)t.height=Math.max(t.height,Math.min(65,18+Math.max(0,900-Math.hypot(t.x,t.z))*.6));
      if((near!==undefined||t.height>=Math.min(65,18+Math.max(0,900-Math.hypot(x,z))*.6))&&Math.hypot(x,z)<1555){t.x=x;t.z=z}
      if(keys.consumePress('KeyT')){
        if(near!==undefined&&t.height<2)arrive(near,70);
        else s.pushToast('Descend onto the north or south helipad first','info');
      }
    }
  }else{
    const rail=t.ride==='rail';
    const v=rail?service(t.time,t.id):air(t.time,t.id);
    t.x=v.x;t.z=v.z;
    t.height='y' in v?v.y:0;
    t.heading='yaw' in v?v.yaw:v.index*Math.PI/2+v.direction*Math.PI/2;
    if(v.parked&&Math.floor(t.time/period)>t.departure)arrive(v.stop,rail?9:56);
  }
  if(!world.pendingPlayerTeleport)Object.assign(world.playerPos,{x:t.x,y:t.height+1,z:t.z});
  world.cameraYaw=t.heading+Math.PI;
  const d=t.ride==='rail'?15:26;
  camera.position.set(t.x-d*Math.sin(t.heading)+6*Math.cos(t.heading),t.height+9,t.z-d*Math.cos(t.heading)-6*Math.sin(t.heading));
  camera.lookAt(t.x,t.height+2,t.z);
  return true;
}
