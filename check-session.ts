import assert from 'node:assert/strict';
import {transit,boardingCheckpoint,airportPoint,point} from './src/world/transit';
import {SAVE_V2_KEY,writeSaveToStorage} from './src/store/saveSchema';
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
const data={savedAt:123} as SaveData;
let stored='';
Object.assign(globalThis,{window:{localStorage:{setItem(key:string,value:string){
  assert.equal(key,SAVE_V2_KEY);
  stored=value;
}}}});
assert.equal(writeSaveToStorage(data),true);
window.localStorage.setItem=()=>{throw new Error('Simulated quota error')};
const warn=console.warn;
try{
  console.warn=()=>{};
  assert.equal(writeSaveToStorage({...data,savedAt:456}),false);
  assert.deepEqual(JSON.parse(stored),data);
}finally{console.warn=warn}
console.log('Five safe boarding points and failed-write preservation passed');
