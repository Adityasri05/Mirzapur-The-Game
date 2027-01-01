import {VEHICLE_SPECS} from '../data/vehicles';
import {PARKED_PROP_BIKES} from '../data/worldLayout';
import type {VehicleCategory} from '../types/game';
import {air,point,service,transit as t} from './transit';

export type Craft='rail'|'air'|'heli';
// Local centre and full dimensions, in metres. Rail travel follows X, aircraft face +Z.
type Hull=[number,number,number,number,number,number];
export const hulls:Record<Craft,Hull[]>={
  rail:[[-16,1.94,0,15.94,3.27,3.25],[0,1.94,0,16.1,3.27,3.25],[16,1.94,0,15.94,3.27,3.25],
    [0,3.77,0,36,.45,1.8]],
  heli:[[0,1.86,0,2.56,2.45,3.55],[0,1.99,2.04,1.86,1.97,1.42],
    [0,2,-3.94,.56,.58,5.61],[0,2.78,-6.66,.32,2.4,1.16],
    [0,3.55,0,.4,1,.4],[0,4,0,12.98,.11,.26],[0,4,0,.26,.11,12.98]],
  air:[[0,2.52,0,3.16,3.14,10],[0,2.66,7,2.28,2.38,4.2],[0,2.55,-6.7,2.14,2.26,3.6],
    [0,2.62,-9,1.21,1.28,1.88],[0,2.65,9.45,1.35,1.36,1.02],
    [0,3,-8,8,.24,2.1],[0,4.64,-7.9,.36,4,2.9],[0,.53,6.25,.47,1.12,.8]],
};
for(const s of [-1,1]){
  hulls.heli.push([s,.21,0,.19,.23,4.7],[s,.67,0,.2,1,.22]);
  hulls.air.push([s*4.7,1.3,.55,1.65,1.62,3.72],[s*1.1,.5,0,.52,1,1]);
  // Follow both swept edges so the player can walk around the wingtips.
  for(let j=0;j<6;j++){
    const f=(j+.5)/6;
    hulls.air.push([s*(1+9.5*f),2.03,.1-2.5*f,9.5/6,.32,4.2-3*f]);
  }
}

export function gearLift(height:number){
  const f=Math.min(1,Math.max(0,(height-5)/14));
  return f*f*(3-2*f);
}
export const gearIndices=hulls.air.flatMap(([,y],i)=>y<1?[i]:[]);

export function craftPose(kind:Craft,id:number){
  if(kind==='rail'){
    const p=service(t.time,id);
    return {x:p.x,y:0,z:p.z,yaw:p.index*Math.PI/2,pitch:0,bank:0};
  }
  if(kind==='air'){
    const p=air(t.time,id);
    return {...p,y:p.y+.12};
  }
  const flying=t.ride==='heli'&&t.id===id;
  const p=flying?t:point(id,0,78);
  return {x:p.x,y:flying?t.height+.12:.12,z:p.z,yaw:flying?t.heading:Math.PI+id*Math.PI/2,pitch:0,bank:0};
}

// Scripted walkers are kinematic and need an explicit footprint test.
export function blockedByCraft(x:number,z:number){
  if(x*x+z*z<850*850)return false;
  for(const kind of ['rail','air','heli'] as const){
    const pose=craftPose(kind,kind==='heli'&&z<0?2:0);
    const dx=x-pose.x,dz=z-pose.z;
    if(pose.y>2||Math.abs(dx)>26||Math.abs(dz)>26)continue;
    const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
    const u=dx*c-dz*s,v=dx*s+dz*c;
    if(hulls[kind].some(([a,b,d,w,h,l])=>pose.y+b-h/2<1.8&&Math.abs(u-a)<w/2+.36&&Math.abs(v-d)<l/2+.36))return true;
  }
  return false;
}

type ParkedProp={x:number;z:number;yaw:number;category:VehicleCategory};
export const vehicleProps=new Set<ParkedProp>([
  {x:42-7.5,z:-25+5.6,yaw:.25,category:'suv'},
  {x:38-6.2,z:22.8-6.8,yaw:Math.PI-.45,category:'jeep'},
  ...PARKED_PROP_BIKES.map((b,i)=>({...b,category:i%2?'scooter' as const:'motorcycle' as const})),
]);
export function insideVehicle(x:number,z:number,v:ParkedProp){
  const dx=x-v.x,dz=z-v.z;
  if(Math.abs(dx)>6||Math.abs(dz)>6)return false;
  const spec=VEHICLE_SPECS[v.category],c=Math.cos(v.yaw),s=Math.sin(v.yaw);
  return Math.abs(dx*c-dz*s)<spec.width/2+.35&&Math.abs(dx*s+dz*c)<spec.length/2+.35;
}
export function sceneryVehicle(p:{kind:string;x:number;z:number;rotY?:number}):ParkedProp|null{
  const category=p.kind==='truck'?'truck':p.kind==='auto_rickshaw'?'auto':
    p.kind==='police_jeep'?'jeep':p.kind==='black_suv'?'suv':null;
  return category?{x:p.x,z:p.z,category,yaw:(p.rotY??0)+(category==='auto'?0:Math.PI)}:null;
}
