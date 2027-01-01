import assert from 'node:assert/strict';
import * as THREE from 'three';
import {routePrograms} from './src/engine/routePrograms';

async function check(disposeEarly:boolean){
  const grass=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const probes=routePrograms(grass);
  const count=probes.group.children.length;
  const meshes=probes.group.children as THREE.Mesh<THREE.BufferGeometry,THREE.Material>[];
  assert(meshes.some(m=>m instanceof THREE.SkinnedMesh));
  assert(meshes.some(m=>m.material instanceof THREE.MeshPhysicalMaterial&&m.material.clearcoat===1&&m.material.side===THREE.DoubleSide));
  assert(meshes.some(m=>m instanceof THREE.InstancedMesh && !m.instanceColor &&
    m.material.map && m.material.customProgramCacheKey()==='mirzapur_road_wetness_v2'));
  let discovered=0,released=0;
  for(const m of meshes)m.material.addEventListener('dispose',()=>released++);
  const gl={
    compileAsync:async(group:THREE.Group)=>assert.equal(group,probes.group),
    getContext:()=>({isContextLost:()=>false}),
    properties:{get:()=>({currentProgram:{getUniforms:()=>discovered++}})}
  } as unknown as THREE.WebGLRenderer;
  const pending=probes.prepare(gl,new THREE.PerspectiveCamera(),new THREE.Scene());
  assert.equal(discovered,0);
  if(disposeEarly)probes.dispose();
  await pending;
  assert.equal(discovered,disposeEarly?0:count);
  if(!disposeEarly)probes.dispose();
  assert.equal(released,count);
  assert.equal(probes.group.children.length,0);
  grass.dispose();
}
await check(false);
await check(true);
console.log('Route shader features, completion ordering and early unmount passed');
