import {isPointInsideBuilding} from './src/data/worldLayout';
import {isPointInWater} from './src/world/roadNetwork';
import assert from 'node:assert/strict';
import {NPC_BY_ID,OPEN_WORLD_NPCS} from './src/data/npcPopulation';
import {NpcSimulationEngine,npcSimEngine} from './src/systems/npcAi';
import {createPlayerMotionTracker,evaluateAndApplyPlayerContacts} from './src/systems/characterPhysicsStep';
const walkers=OPEN_WORLD_NPCS.filter(n=>n.id.startsWith('crosswalk_'));
assert.equal(walkers.length,81);
for(const w of walkers){
 const other=NPC_BY_ID[w.id.replace('crosswalk_','street_local_')];
 assert.notEqual(other.appearance?.gender,w.appearance?.gender);
 for(const p of [w.position,...w.waypoints!])assert(Math.hypot(p.x,p.z)<1110);
}
for(const w of [...walkers,NPC_BY_ID.chowk_sudha,NPC_BY_ID.chowk_anita]){
 for(const p of [w.position,...w.waypoints!]){
   assert(!isPointInsideBuilding(p.x,p.z,.42),w.id);
   assert(!isPointInWater(p.x,p.z,0),w.id);
 }
}
const a=NPC_BY_ID.chowk_sudha,b=NPC_BY_ID.chowk_anita;
npcSimEngine.reset([a]);
npcSimEngine.step(.05,12,0,-10,8,null);
const r=npcSimEngine.records[0];
const x=r.x+.72,z=r.z;
evaluateAndApplyPlayerContacts(createPlayerMotionTracker(),x,z,0,0,false);
assert(!r.hostile);
evaluateAndApplyPlayerContacts(createPlayerMotionTracker(),x,z,-2,0,false);
assert(r.hostile);
let hits=0;
for(let i=0;i<50;i++)npcSimEngine.step(.05,12,0,x,z,null,i*.05,()=>hits++);
assert(hits>0);
npcSimEngine.step(.05,12,0,x+24,z,null);
assert(!r.hostile);
const sim=new NpcSimulationEngine([a,b]);
let fell=false,swung=false;
for(let i=0;i<550;i++){
 sim.step(.05,12,0,-14,4,null,i*.05,()=>assert.fail('Bystander hit'));
 fell ||= sim.records.some(r=>r.knockdownTimer>0);
 swung ||= sim.records.some(r=>r.swing>0);
}
console.log({hits,fell,swung},sim.records.map(r=>[r.behavior,r.x,r.z,r.health]));
assert(fell&&swung);
assert(sim.records.every(r=>r.behavior==='walk'&&!r.hostile));
