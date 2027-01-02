import assert from 'node:assert/strict';
import {mappedRoads,streetRoute} from './src/world/streetRoute';
const home={x:-3,z:7};
for(const [x,z] of [[60,-592],[-180,-592],[300,-592],[975,0],[-42,920],[-42,-920],[760,-460],[-313,94],[-236,-53],[300,-300]]){
  const path=streetRoute(home,{x,z});
  assert(path.length>1);
  assert.deepEqual(path.at(-1),{x,z});
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i];
    assert(mappedRoads.some(r=>[a,b].every(p=>r.orientation==='ew'
      ?p.z===r.coord&&p.x>=r.from&&p.x<=r.to
      :p.x===r.coord&&p.z>=r.from&&p.z<=r.to)));
  }
  console.log(x,z,path.length,'points on roads');
}
assert.deepEqual(streetRoute({x:30,z:0},{x:40,z:0}),[{x:30,z:0},{x:40,z:0}]);
assert.equal(streetRoute({x:140,z:98},{x:40,z:0})[0].x,140);
