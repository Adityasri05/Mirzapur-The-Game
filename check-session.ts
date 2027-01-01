import assert from 'node:assert/strict';
import {transit,boardingCheckpoint,airportPoint,point} from './src/world/transit';
import {SAVE_V2_KEY,writeSaveToStorage,BACKUP_KEY,readSaveFromStorage} from './src/store/saveSchema';
import type {SaveData} from './src/types/game';

for(const ride of ['air','heli','rail'] as const){
  for(const origin of ride==='air'?[1]:[0,2]){
    Object.assign(transit,{ride,origin,height:115,x:22,z:33});
    const safe=boardingCheckpoint()!;
    const landing=ride==='air'?airportPoint(origin,0,56):point(origin,0,ride==='rail'?9:70);
    assert.deepEqual(safe.pos,{...landing,y:0});
  }
}
transit.ride='';
assert.equal(boardingCheckpoint(),null);
const data={version:2,savedAt:123,money:1700,playerPos:{x:-3.4,y:0,z:7.65}} as SaveData;
const slots=new Map<string,string>();
Object.assign(globalThis,{window:{localStorage:{
 getItem:(key:string)=>slots.get(key)??null,
 setItem:(key:string,value:string)=>slots.set(key,value)
}}});
assert(writeSaveToStorage(data));
assert(writeSaveToStorage({...data,savedAt:456}));
assert.equal(JSON.parse(slots.get(BACKUP_KEY)!).savedAt,123);
slots.set(SAVE_V2_KEY,'{bad json');
assert.equal(readSaveFromStorage()?.data.money,1700);
assert.equal(readSaveFromStorage()?.recovered,true);
assert(writeSaveToStorage({...data,savedAt:789}));
assert.equal(JSON.parse(slots.get(BACKUP_KEY)!).savedAt,123);
window.localStorage.setItem=()=>{throw Error('quota')};
assert.equal(writeSaveToStorage(data),false);
assert.equal(readSaveFromStorage()?.data.savedAt,789);
console.log('Boarding points, backup recovery and quota failure passed');

import {worldSpatialGrid} from './src/world/spatialHash';
import {findSafeVehicleExitPos} from './src/systems/vehicleRegistry';
import {VEHICLE_SPECS} from './src/data/vehicles';
import {TRAFFIC_LANES} from './src/systems/trafficAi';
import {ROAD_LINES} from './src/world/roadNetwork';
import type {VehicleCategory} from './src/types/game';
for(const category of Object.keys(VEHICLE_SPECS) as VehicleCategory[]){
  for(const angle of [0,1.1]){
    const exit=()=>findSafeVehicleExitPos(0,0,angle,category,'qa');
    const first=exit();
    assert(first,category);
    worldSpatialGrid.insert({id:'qa-block',label:'Barrier',kind:'shop',...first,width:.7,depth:.7,height:3});
    const second=exit();
    assert(second && Math.hypot(second.x-first.x,second.z-first.z)>1,category);
    worldSpatialGrid.insert({id:'qa-block',label:'Barrier',kind:'shop',x:0,z:0,width:20,depth:20,height:3});
    assert.equal(exit(),null,category);
    worldSpatialGrid.remove('qa-block');
  }
}
const local=TRAFFIC_LANES.filter(l=>l.local);
assert(local.length>0);
for(const lane of local){
 const road=ROAD_LINES.find(r=>r.id===lane.roadId)!;
 assert(road.tier==='lane' && road.width>=4.6 && lane.speedLimit<=4.2);
}
console.log(Object.keys(VEHICLE_SPECS).length,'vehicle exit types and',local.length,'slow lane directions passed');
