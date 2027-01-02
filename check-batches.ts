import * as THREE from 'three';
import assert from 'node:assert/strict';
import {streetSource,StreetBatches} from './src/engine/streetBatches';
const geo=new THREE.BoxGeometry(),mat=new THREE.MeshStandardMaterial();
const items=Array.from({length:180},(_,i)=>{
 const mesh=new THREE.Mesh(geo,mat);
 mesh.position.x=i;mesh.updateMatrixWorld();
 return streetSource(mesh)!;
});
const batches=new StreetBatches();
function frame(ids:number[]){
 for(const i of ids)batches.submit(items[i]);
 batches.flush();
 const draw=batches.children[0] as THREE.InstancedMesh;
 assert.equal(draw.visible,!!ids.length);
 if(ids.length){
  assert.equal(draw.count,ids.length);
  ids.forEach((id,i)=>assert.equal(draw.instanceMatrix.array[i*16+12],id));
 }
 return draw.instanceMatrix;
}
frame([0,1,2]).clearUpdateRanges();
const attr=frame([0,1,3]);
assert.equal(attr.updateRanges[0].start,32);
frame([0,5,7]);
assert.equal(attr.updateRanges[0].start,16);
frame([0]);frame([]);frame([7,3,1]);frame(items.map((_,i)=>i));frame([0,1,2,8,4,5]);
batches.dispose();
console.log('Static prefix, pending upload, shrink, reappearance and reallocation passed');
