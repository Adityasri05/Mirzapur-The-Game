import assert from 'node:assert/strict';
import {createAnimals,advanceAnimal,species} from './src/world/fauna';
import {reserve,ridgeHeight,forest,edge} from './src/world/outerWorld';
import {immersionAt} from './src/world/roadNetwork';
const all=createAnimals();
assert.equal(new Set(all.map(a=>a.kind)).size,species.length);
const tiger=all[0];
let damage=0;
for(let i=0;i<200;i++)damage+=advanceAnimal(tiger,.05,i*.05,917,4,false);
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
