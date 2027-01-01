import { accessRoads } from './src/world/transit';
import assert from 'node:assert/strict';
import { buildChunkData } from './src/world/chunkData';
import { ROAD_LINES, isPointOnRoad, isPointInWater } from './src/world/roadNetwork';
import { createInitialFleetMap, VEHICLE_SPECS, INITIAL_FLEET_VEHICLES } from './src/data/vehicles';
import { BUILDING_COLLIDERS } from './src/data/worldLayout';

const lanes = ROAD_LINES.filter(r => r.tier === 'lane');
const chunks = Array.from({ length: 100 }, (_, n) => buildChunkData(n % 10 - 5, Math.floor(n / 10) - 5));
const structures = chunks.flatMap(c => c.structures);
const trees = chunks.flatMap(c => c.trees);
const bikes = INITIAL_FLEET_VEHICLES.filter(v => v.id.startsWith('gali_bike_'));

for (const r of lanes) {
  for (const end of [r.from, r.to]) {
    const [x,z]=r.orientation==='ew'?[end,r.coord]:[r.coord,end];
    const continues=accessRoads.some(([a,b,c,d])=>(a===x&&b===z)||(c===x&&d===z));
    assert(continues || ROAD_LINES.some(s => s!==r && (s.orientation === r.orientation
      ? s.coord===r.coord && (s.from===end||s.to===end)
      : s.coord === end && s.from <= r.coord && s.to >= r.coord)), r.id + ' disconnected at ' + end);
  }
  const ew = r.orientation === 'ew';
  for (let a = r.from + 0.5; a < r.to; a++) {
    const [x, z] = ew ? [a, r.coord] : [r.coord, a];
    assert(!isPointInWater(x, z, r.width / 2), r.id + ' crosses water');
    assert(buildChunkData(Math.floor(x / 120), Math.floor(z / 120)).roads.some(strip =>
      Math.abs(x - strip.x) <= strip.width / 2 + 0.01 && Math.abs(z - strip.z) <= strip.depth / 2 + 0.01),
      r.id + ' missing at ' + a);
  }
  for (const s of [...structures, ...BUILDING_COLLIDERS]) {
    const a = ew ? s.x : s.z, half = (ew ? s.width : s.depth) / 2;
    assert(a + half <= r.from || a - half >= r.to ||
      Math.abs((ew ? s.z : s.x) - r.coord) >= (r.width + (ew ? s.depth : s.width)) / 2,
      r.id + ' blocked by ' + s.id);
  }
}
for (const t of trees) assert(!isPointOnRoad(t.x, t.z, 2), 'Tree on road');
for (const v of INITIAL_FLEET_VEHICLES) {
  const margin = VEHICLE_SPECS[v.category].length / 2 + 1;
  assert(!structures.some(s => s.id.startsWith('chk_') &&
    Math.abs(v.position.x-s.x) < s.width/2 + margin &&
    Math.abs(v.position.z-s.z) < s.depth/2 + margin), v.id + ' lacks exit clearance');
}
for (const v of bikes) {
  const { x, z } = v.position;
  assert(!isPointOnRoad(x,z,0.4), v.id + ' on road');
  assert(!trees.some(t => Math.hypot(x - t.x, z - t.z) < 1.5), v.id + ' in tree');
  assert(!structures.some(s => Math.abs(x - s.x) < s.width/2 + 1 &&
    Math.abs(z - s.z) < s.depth/2 + 1), v.id + ' in building');
}
const homes = structures.filter(s => s.kind === 'house' && s.id.startsWith('chk_'));
for (const s of homes) assert(lanes.some(r => r.orientation === 'ew' &&
  s.x >= r.from && s.x <= r.to && Math.abs(s.z + (s.facesNorth ? -1 : 1) * s.depth / 2 - r.coord) < 8), s.id + ' lacks frontage');
console.log({lanes: lanes.length, homes: homes.length, structures: structures.length, trees: trees.length, bikes: bikes.length});

const claimed = createInitialFleetMap({
  traffic_7: { pos: { x: -48, y: 0, z: -20 }, yaw: 1, health: 60, fuel: 42, category: 'motorcycle' },
});
assert.equal(claimed.traffic_7.z, -20);
assert.equal(claimed.traffic_7.fuel, 42);
assert.equal(claimed.traffic_7.category, 'motorcycle');

const towers=structures.filter(s=>s.id.startsWith('tower_'));
assert.equal(towers.length,4);
for(const tower of towers){
  for(const p of [...structures,...BUILDING_COLLIDERS,...trees]){
    if(p===tower)continue;
    assert(Math.abs(p.x-tower.x)>9+('width' in p?p.width/2:2) ||
      Math.abs(p.z-tower.z)>8+('depth' in p?p.depth/2:2),tower.id+' overlaps scenery');
  }
  for(const road of ROAD_LINES){
    const ew=road.orientation==='ew',along=ew?tower.x:tower.z;
    assert(along<road.from-10||along>road.to+10||
      Math.abs((ew?tower.z:tower.x)-road.coord)>road.width/2+10,tower.id+' overlaps road');
  }
}
