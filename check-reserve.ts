import assert from 'node:assert/strict';
import {createAnimals,advanceAnimal,species} from './src/world/fauna';
import {reserve,ridgeHeight,forest,edge} from './src/world/outerWorld';
import {immersionAt} from './src/world/roadNetwork';
const all=createAnimals();
assert.equal(new Set(all.map(a=>a.kind)).size,species.length);
const tiger=all[0];
let damage=0;
for(let i=0;i<200;i++)damage+=advanceAnimal(tiger,.05,i*.05,1217,4,false);
assert(damage>=17);
for(const a of all.filter(a=>a.wild)){
  for(let i=0;i<500;i++){
    const hit=advanceAnimal(a,.05,i*.05,i<200?0:a.x+2,i<200?0:a.z+2,true);
    assert.equal(hit,0);
    assert(reserve(a.x,a.z),a.kind+' escaped');
  }
}
assert.equal(immersionAt(1000,-556),1);
assert.equal(ridgeHeight(-1110,-556),0);
assert(ridgeHeight(0,edge)>10);
const trees=forest().flatMap(s=>s.trunks);
assert(trees.every(t=>Math.abs(t[2]+556)>35));
console.log({animals:all.length,trees:trees.length,attackDamage:damage});

import {crocodilePatrol} from './src/world/fauna';
import {ghatX} from './src/world/outerWorld';
import {isPointOnRoad} from './src/world/roadNetwork';
for(let i=-145;i<=145;i++)for(let t=0;t<50;t+=.25){
  const croc=crocodilePatrol(i,t);
  if(croc){
    assert(Math.abs(croc.x-ghatX)>255);
    assert(Math.abs(croc.z+556)<25);
  }
}
const pets=all.filter(a=>a.kind==='dog'||a.kind==='cat');
let independent=0;
for(let n=0;n<900;n++){
  for(const a of pets){
    advanceAnimal(a,.05,n*.05,0,0,false);
    assert(!isPointOnRoad(a.x,a.z,.25),a.kind+' in traffic');
  }
  if(pets[0].moving!==pets[1].moving)independent++;
}
assert(independent>150);
assert(all.filter(a=>a.calf).length>=18);
console.log('Pet paths, calf spawns and ghat exclusion passed');

import * as THREE from 'three';
import {batchScenery} from './src/engine/batchScenery';
const tile=new THREE.Group();
tile.visible=false;
const panel=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
const flag=panel.clone();
flag.userData.animated=true;
tile.add(panel,panel.clone(),flag);
const restore=batchScenery(tile);
assert(!tile.visible&&!panel.visible&&flag.visible&&flag.matrixAutoUpdate);
assert.equal(tile.children.filter(c=>c instanceof THREE.InstancedMesh).length,1);
restore();
assert(panel.visible&&panel.matrixAutoUpdate&&tile.children.length===3);
console.log('Hidden tile batching, animated flags and cleanup passed');

const finishes=new THREE.Group();
const cube=new THREE.BoxGeometry();
for(const value of [.17,.84]){
  finishes.add(new THREE.Mesh(cube,new THREE.MeshStandardMaterial({roughness:value,metalness:1-value})));
}
const release=batchScenery(finishes);
const group=finishes.children.find(c=>c instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
assert(group&&group.count===2);
const surface=group.geometry.getAttribute('surfaceFinish');
assert(Math.abs(surface.getX(0)-.17)<1e-5&&Math.abs(surface.getY(1)-.16)<1e-5);
assert(!cube.getAttribute('surfaceFinish'));
release();
assert(finishes.children.length===2&&finishes.children.every(child=>child.visible));
console.log('Per-instance roughness, metalness and geometry isolation passed');

import {StreetBatches,streetSource} from './src/engine/streetBatches';
const street=new StreetBatches();
const releases=[];
for(const x of [0,120]){
  const block=new THREE.Group();
  for(const i of [0,1]){
    const panel=new THREE.Mesh(cube,new THREE.MeshStandardMaterial({
      color:i?'#168882':'#b22053',roughness:i?.8:.2,metalness:x?.45:.12,
    }));
    panel.position.x=x+i;
    block.add(panel);
  }
  releases.push(batchScenery(block));
  const source=block.children.find(m=>m instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
  street.submit(streetSource(source)!);
}
street.flush();
assert.equal(street.children.length,1);
const joined=street.children[0] as THREE.InstancedMesh;
assert.equal(joined.count,4);
const joinedFinish=joined.geometry.getAttribute('surfaceFinish');
for(let i=0;i<4;i++){
  const color=new THREE.Color(), matrix=new THREE.Matrix4();
  joined.getColorAt(i,color);
  joined.getMatrixAt(i,matrix);
  assert.equal(color.getHex(),i%2?0x168882:0xb22053);
  assert(Math.abs(joinedFinish.getX(i)-(i%2?.8:.2))<1e-5);
  assert(Math.abs(joinedFinish.getY(i)-(i<2?.12:.45))<1e-5);
  assert.equal(matrix.elements[12],i<2?i:i+118);
}
for(const dispose of releases)dispose();
street.dispose();
assert(!cube.getAttribute('surfaceFinish'));
console.log('Cross-chunk colors, surface finish and placement passed');

import {batchTown,submitTown,setShadowView} from './src/world/occlusion';
{
  const root=new THREE.Group(), batches=new StreetBatches();
  root.position.set(12,0,0);
  for(const [x,color] of [[0,0xcc2233],[60,0x33cc22],[120,0x2233cc]]){
    const mesh=new THREE.Mesh(cube,new THREE.MeshStandardMaterial({color}));
    mesh.position.x=x;mesh.castShadow=true;root.add(mesh);
  }
  const undo=batchTown(root);
  const view=(x:number)=>{
    const camera=new THREE.OrthographicCamera(-4,4,4,-4,.1,40);
    camera.position.set(x,0,10);camera.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  };
  const eye=new THREE.Vector3(12,0,10);
  setShadowView(view(72));submitTown(eye,view(12),true,batches);batches.flush();
  assert.equal(batches.children.length,1);
  const draw=batches.children[0] as THREE.InstancedMesh;
  assert.equal(draw.count,2);
  const c=new THREE.Color(),m=new THREE.Matrix4();
  draw.getColorAt(1,c);draw.getMatrixAt(1,m);
  assert.equal(c.getHex(),0x33cc22);
  assert.equal(m.elements[12],72);
  setShadowView(view(132));submitTown(eye,view(12),true,batches);batches.flush();
  draw.getColorAt(1,c);assert.equal(c.getHex(),0x2233cc);
  setShadowView();undo();batches.dispose();
  assert(root.children.every(child=>child.visible));
  console.log('Town transforms, singleton paint and moving shadow camera passed');
}

import {applyRoadWetnessShader} from './src/engine/materialRegistry';
{
  const material=new THREE.MeshStandardMaterial();
  applyRoadWetnessShader(material);
  const road=new THREE.PlaneGeometry(), draws=new StreetBatches();
  for(const x of [25,85]){
    const strip=new THREE.Mesh(road,material);
    strip.position.x=x;strip.updateMatrixWorld();
    draws.submit(streetSource(strip)!);
  }
  draws.flush();
  const draw=draws.children[0] as THREE.InstancedMesh;
  assert.equal(draws.children.length,1);assert.equal(draw.count,2);
  assert.equal(draw.material,material);
  assert.equal(draw.instanceMatrix.array[28],85);
  draws.dispose();material.dispose();road.dispose();
}

import {indexTile} from './src/world/occlusion';
{
  const root=new THREE.Group(), packed=new THREE.Group(), mixed=new THREE.Group();
  const panel=new THREE.Mesh(cube,new THREE.MeshStandardMaterial());
  const moving=panel.clone();moving.userData.animated=true;
  packed.add(panel);mixed.add(panel.clone(),moving);
  root.add(packed,mixed);root.updateMatrixWorld();
  const restore=indexTile(root);
  assert(!packed.visible&&mixed.visible&&moving.visible);
  restore();assert(packed.visible&&panel.visible);
  panel.material.dispose();
}

{
  const tile=new THREE.Group(), mount=new THREE.Group();
  tile.name='chunk_vis_2,-1';mount.position.set(326,0,-22);
  mount.userData.animated=true;
  const placeholder=new THREE.Mesh(cube,new THREE.MeshStandardMaterial());
  mount.add(placeholder,placeholder.clone());tile.add(mount);
  const undo=batchScenery(tile), clear=indexTile(tile);
  assert(placeholder.visible && placeholder.matrixAutoUpdate);
  mount.clear();
  const loaded=placeholder.clone();
  mount.add(loaded);tile.updateMatrixWorld(true);
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(loaded.matrixWorld).toArray(),[326,0,-22]);
  clear();undo();placeholder.material.dispose();
}
{
  const root=new THREE.Group(),sign=new THREE.Group(),flag=new THREE.Group();
  root.position.x=12;
  flag.userData.animated=true;
  sign.add(flag);root.add(sign);
  const restore=batchTown(root);
  let visits=0;
  const original=sign.updateMatrixWorld;
  sign.updateMatrixWorld=function(force){visits++;original.call(this,force)};
  flag.position.x=3;
  root.updateMatrixWorld(true);
  assert.equal(visits,0);
  assert.equal(flag.matrixWorld.elements[12],15);
  restore();root.updateMatrixWorld(true);
  assert.equal(visits,1);
}
