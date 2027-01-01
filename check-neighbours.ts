import assert from 'node:assert/strict';
import {neighbours} from './src/data/neighbours';
import {NPC_BY_ID} from './src/data/npcPopulation';
import {DIALOGUE_TREES} from './src/data/missions';
import {buildChunkData} from './src/world/chunkData';
import {isPointOnRoad} from './src/world/roadNetwork';
for(const [x,z,,name,,gender] of neighbours){
  const npc=NPC_BY_ID['neighbour_'+name];
  assert(npc.interactable && npc.appearance?.gender===gender);
  const tree=DIALOGUE_TREES[npc.dialogueId!];
  const start=tree.nodes[tree.startNodeId];
  assert.equal(start.speaker,name);
  assert(start.choices?.length);
  assert(tree.nodes[start.choices[0].nextNodeId!].text);
  const chunk=buildChunkData(Math.floor(x/120),Math.floor(z/120));
  const home=chunk.structures.find(s=>s.id==='courtyard_'+name)!;
  assert(home && chunk.colliders.some(c=>c.id===home.id));
  for(const other of chunk.structures)if(other!==home)
    assert(Math.abs(x-other.x)>(home.width+other.width)/2||Math.abs(z-other.z)>(home.depth+other.depth)/2);
  assert(!isPointOnRoad(x,z,5));
}
console.log(neighbours.length,'neighbour conversations and plots passed');

import {INITIAL_FLEET_VEHICLES} from './src/data/vehicles';
import {OPEN_WORLD_NPCS} from './src/data/npcPopulation';
const locals=OPEN_WORLD_NPCS.filter(n=>n.id.startsWith('street_local_'));
assert.equal(locals.length,81);
assert.equal(locals.filter(n=>n.appearance?.gender==='female').length,41);
for(const n of locals){
  assert(n.waypoints?.length===2);
  for(const p of n.waypoints)assert(Math.hypot(p.x,p.z)<1110);
}
const added=INITIAL_FLEET_VEHICLES.filter(v=>v.id.startsWith('extra_'));
assert.equal(added.length,36);
for(const v of added)assert(!isPointOnRoad(v.position.x,v.position.z,1.3),v.id);
console.log('81 walking routes and 36 off-road vehicle spawns passed');
