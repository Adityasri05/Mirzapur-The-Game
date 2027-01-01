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
