import assert from 'node:assert/strict';
import { immersionAt, ROAD_LINES } from './src/world/roadNetwork';
import { venues } from './src/world/venues';
import { buildChunkData } from './src/world/chunkData';
import { ChunkManager } from './src/world/chunkManager';
import { DEFAULT_UNLOCKED_ACTIVITIES } from './src/systems/missionEngine';
import { INITIAL_FLEET_VEHICLES } from './src/data/vehicles';

const manager=new ChunkManager();
manager.update(-20,1);
for (const z of [-1,1,-3,2,-5,3]) assert(!manager.update(-20,z).changed);
assert(manager.update(-20,-9).changed);
assert(manager.update(90,-535).changed);
assert.equal(immersionAt(90,-526),0);
assert.equal(immersionAt(90,-529),.5);
assert.equal(immersionAt(90,-535),1);
assert.equal(immersionAt(-578,-430),1);
assert.equal(immersionAt(-340,-215),1);
for (const road of ROAD_LINES.filter(r=>r.bridgeSpan))
  for(let z=-584;z<=-528;z++) assert.equal(immersionAt(road.coord,z),0);

for(const {landmark:l,activity:a} of venues) {
  const chunk=buildChunkData(l.chunkCx,l.chunkCz);
  assert(chunk.structures.some(s=>s.id===l.id),l.id);
  assert(DEFAULT_UNLOCKED_ACTIVITIES.includes(a.id));
  assert(!chunk.colliders.some(b=>Math.abs(b.x-a.pos.x)<b.width/2+.55 && Math.abs(b.z-a.pos.z)<b.depth/2+.55),l.id+' blocked entrance');
  const b=l.structure;
  assert(!INITIAL_FLEET_VEHICLES.some(v=>Math.abs(v.position.x-b.x)<b.width/2+2 && Math.abs(v.position.z-b.z)<b.depth/2+2),l.id+' vehicle');
}
console.log('Passed boundary jitter, district transfer, water, bridge and '+venues.length+' venue checks');
import {FAST_TRAVEL_POINTS} from './src/data/fastTravel';
import {isPointInsideBuilding} from './src/data/worldLayout';
const allBlocks=manager.getLoadedChunks().flatMap(e=>e.data.colliders);
for(const f of FAST_TRAVEL_POINTS.filter(f=>f.id.startsWith('ft_venue_'))){
  const {x,z}=f.pos;
  assert(!isPointInsideBuilding(x,z,1.3)&&immersionAt(x,z)===0,f.label);
  assert(!allBlocks.some(b=>Math.abs(b.x-x)<b.width/2+1.35&&Math.abs(b.z-z)<b.depth/2+3.05),f.label+' blocked arrival');
}
import {behindHouse} from './src/world/occlusion';
assert(behindHouse({x:-24,y:3,z:11},-60,300,74));
assert(!behindHouse({x:-24,y:3,z:11},300,300,74));
assert(!behindHouse({x:-24,y:14,z:11},-60,300,74));
assert(!behindHouse({x:-24,y:3,z:11},-24,12,74));
