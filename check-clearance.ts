import {SHOP_SPECS,RESIDENTIAL_SPECS} from './src/data/worldLayout';
import {houses,point} from './src/world/transit';
import {SKYLINE_SILHOUETTES} from './src/systems/environmentArt';
import {mappedRoads} from './src/world/streetRoute';
import {buildChunkData} from './src/world/chunkData';
import {ROAD_LINES,awningDepth,immersionAt} from './src/world/roadNetwork';
import assert from 'node:assert/strict';
const chunks=Array.from({length:100},(_,i)=>buildChunkData(i%10-5,Math.floor(i/10)-5));
const boxes=chunks.flatMap(c=>c.colliders);
const buildings=chunks.flatMap(c=>c.structures);
const awnings=buildings.flatMap(b=>{
  const depth=awningDepth(b);
  if(depth<=.55)return [];
  return [{...b,width:b.width*.86,depth,z:b.z+(b.facesNorth?-1:1)*(b.depth/2+.06+depth/2)}];
});
for(const bridge of ROAD_LINES.filter(r=>r.bridgeSpan)){
  for(let z=-588;z<=-522;z++)for(const side of [-1,1])
    assert.equal(immersionAt(bridge.coord+side*bridge.width*.25,z),0);
}
const horizon=SKYLINE_SILHOUETTES.map(b=>{
  const co=Math.abs(Math.cos(b.yaw)),si=Math.abs(Math.sin(b.yaw));
  return {...b,width:co*(b.width+1.4)+si*(b.depth+1.2),depth:si*(b.width+1.4)+co*(b.depth+1.2)};
});
const regional=houses.map(h=>({id:h.id,...point(h.i,h.x,h.z),width:h.i%2?13:14,depth:h.i%2?14:13}));
const core=[...SHOP_SPECS,...RESIDENTIAL_SPECS];
for(const list of [boxes,buildings,awnings,horizon,regional,core]){
  const conflicts:string[]=[],near:string[]=[];
  for(const b of list)for(const r of mappedRoads){
    const ew=r.orientation==='ew';
    const along=ew?b.x:b.z, cross=ew?b.z:b.x;
    const end=(ew?b.width:b.depth)/2;
    if(along+end<=r.from || along-end>=r.to)continue;
    const gap=Math.abs(cross-r.coord)-(ew?b.depth:b.width)/2-r.width/2;
    if(gap<-.00001)conflicts.push([b.id,r.id,gap.toFixed(2)].join(' '));
    else if(gap+.00001<(r.tier==='lane'?1.2:2.5))near.push([b.id,r.id,gap.toFixed(2)].join(' '));
  }

  console.log(list.length,'road conflicts',conflicts.length,conflicts.slice(0,18),'frontage review',near.length,near.slice(0,10));
  assert.deepEqual(conflicts,[]);
  assert.deepEqual(near,[]);
}
