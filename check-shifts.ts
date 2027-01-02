import {OPEN_WORLD_NPCS} from './src/data/npcPopulation';
import {NpcSimulationEngine} from './src/systems/npcAi';
import {liveWorld} from './src/systems/liveWorld';
import assert from 'node:assert/strict';
const shifts=OPEN_WORLD_NPCS.filter(n=>n.id.startsWith('shift_'));
assert.equal(new Set(shifts.map(n=>n.districtId)).size,8);
assert.equal(new Set(shifts.map(n=>n.name)).size,shifts.length);
assert.equal(new Set(shifts.map(n=>n.ambientLines![0])).size,shifts.length);
for(const person of shifts){
  const sim=new NpcSimulationEngine([person]);
  const r=sim.records[0],{x,z}=person.position;
  const tick=(hour:number)=>sim.step(.05,hour,0,x+2,z,null);
  tick(2);assert(!r.visible);
  tick(12);assert(r.visible);
  sim.provoke(r);
  assert(!r.hostile && r.fleeTimer>0);
  assert(liveWorld.ambientSubtitle?.npcId===person.id);
  sim.applyDamageToNpc(person.id,5,x+2,z,4);
  assert(r.knockdownTimer>0);
  let recovered=false;
  for(let i=0;i<80;i++){tick(12);recovered ||= r.recoverTimer>0;}
  assert(recovered&&!r.recoverTimer&&!r.knockdownTimer);
}
console.log(shifts.length,'scheduled residents, eight districts, daytime visibility, distinct lines, flight, fall and recovery passed');

const vendor=OPEN_WORLD_NPCS.find(n=>n.id==='npc_chaiwala')!;
const stall=new NpcSimulationEngine([vendor]);
for(let frame=0;frame<820;frame++){
  stall.step(.05,10.5,0,vendor.position.x+3.25,vendor.position.z,null);
  const actor=stall.records[0];
  assert(actor.visible && !actor.hostile && !actor.moving);
  assert.equal(actor.x,vendor.position.x);
  assert.equal(actor.z,vendor.position.z);
}
console.log('Opening vendor held his counter through a complete scheduled break cycle');
