import {writeFileSync} from 'node:fs';
import {BUILDING_COLLIDERS} from '../src/data/worldLayout';
import {ROAD_LINES} from '../src/world/roadNetwork';
import {buildChunkData} from '../src/world/chunkData';
import {INTERIORS} from '../src/data/interiors';

// World axes in centimetres: north (-z) = Unreal forward, east = right.
const boxes=new Map<string,{id:string,location:number[],scale:number[]}>();
function box(id:string,x:number,y:number,z:number,w:number,h:number,d:number){
  if(![x,y,z,w,h,d].every(Number.isFinite)||Math.min(w,h,d)<=0)throw Error(id);
  boxes.set(id,{id,location:[-100*z,100*x,100*y],scale:[d,w,h]});
}
for(const r of ROAD_LINES){
  const ew=r.orientation==='ew',mid=(r.from+r.to)/2,length=r.to-r.from;
  box('Road_'+r.id,ew?mid:r.coord,-.06,ew?r.coord:mid,ew?length:r.width,.12,ew?r.width:length);
}
for(let i=-5;i<5;i++)for(let j=-5;j<5;j++){
  for(const b of buildChunkData(i,j).structures)
    box('City_'+b.id,b.x,b.height/2,b.z,b.width,b.height,b.depth);
}
for(const b of BUILDING_COLLIDERS)box('City_'+b.id,b.x,b.height/2,b.z,b.width,b.height,b.depth);
// Interior is a separate level in the browser. Stage it above town for inspection.
const home=INTERIORS.player_home;
box('Home_floor',0,49.95,0,home.width,.1,home.depth);
for(const b of [...home.walls,...home.props])box('Home_'+b.id,b.x,50+b.h/2,b.z,b.w,b.h,b.d);
writeFileSync('unreal/layout.json',JSON.stringify([...boxes.values()]));
console.log(boxes.size,'Unreal blockout boxes');
