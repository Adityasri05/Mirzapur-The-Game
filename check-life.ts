import assert from 'node:assert/strict';
import {createPlayerSlice} from './src/store/slices/playerSlice';
import {createAnimals,advanceAnimal} from './src/world/fauna';
import {npcSimEngine} from './src/systems/npcAi';
import {createPlayerMotionTracker,evaluateAndApplyPlayerContacts} from './src/systems/characterPhysicsStep';
import {homeDoors,nearbyHome} from './src/world/homeDoors';
import {INTERIORS,getInteriorColliders} from './src/data/interiors';
import {buildChunkData} from './src/world/chunkData';
const state:any={phase:'playing'};
Object.assign(state,createPlayerSlice((data:any)=>Object.assign(state,data),()=>state,{} as any));
const tiger=createAnimals()[0];
const hp=[];
for(let n=0;n<400&&state.health>0;n++){
  const hit=advanceAnimal(tiger,.05,n*.05,tiger.x+1,tiger.z,false);
  if(hit){state.damagePlayer(hit);hp.push(state.health)}
}
assert.deepEqual(hp,[83,66,49,32,15,0]);
assert.equal(state.phase,'dead');
state.fastTravelTo=(id:string)=>id==='ft_venue_2';
state.saveGame=()=>{};
state.respawnAtHospital();
assert.equal(state.health,100);
assert.equal(state.phase,'playing');
console.log('Bite damage and hospital recovery',hp);
const npc=npcSimEngine.records[0];
Object.assign(npc,{visible:true,zone:'active',x:725,z:134});
const tr=createPlayerMotionTracker();
const hit=evaluateAndApplyPlayerContacts(tr,725.72,134,-5,0,false);
assert.equal(hit?.npcHitId,npc.def.id);
assert(npc.knockdownTimer>0&&tr.pendingKnockdownSec>0);
console.log('Both collision participants knocked down');
const blocks=Array.from({length:100},(_,i)=>buildChunkData(i%10-5,Math.floor(i/10)-5));
const solids=blocks.flatMap(c=>c.colliders);
const doors=blocks.flatMap(c=>homeDoors(c.cx,c.cz));
assert(doors.length>100);
for(const door of doors){
 const {x,z}=door.exitPos;
 assert.equal(nearbyHome(x,z)?.id,door.id);
 assert(!solids.some(b=>Math.abs(b.x-x)<b.width/2+.4&&Math.abs(b.z-z)<b.depth/2+.4),door.id);
 const room=INTERIORS[door.interiorId];
 for(const p of [room.spawnPos,room.exitDoorPos])assert(!getInteriorColliders(room.id).some(b=>Math.abs(b.x-p.x)<b.width/2+.39&&Math.abs(b.z-p.z)<b.depth/2+.39));
}
console.log(doors.length,'doors checked',doors[0]);
