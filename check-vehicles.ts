import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {vehicleTemplate} from './src/engine/vehicleTemplate';
import type {Object3D,Mesh} from 'three';
function stats(root:Object3D){
  let draws=0,tris=0;
  root.traverseVisible(o=>{
    const m=o as Mesh;
    if(m.isMesh){draws++;tris+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}
  });
  return {draws,tris};
}
async function check(){
 for(const model of ['sedan','jeep','cruiser','suv','auto','pickup','scooter','truck']){
  const bytes=readFileSync('public/assets/models/'+model+'.glb');
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .register(()=>({name:'KHR_texture_basisu',loadTexture:()=>Promise.resolve(null)})).parseAsync(Uint8Array.from(bytes).buffer,'');
  const template=vehicleTemplate(scene);
  const before=stats(scene),after=stats(template);
  assert.equal(before.tris,after.tris);
  assert(after.draws<=before.draws);
  scene.traverse(n=>{if(/wheel|kickstand|^door_(FL|L)$|fork|handlebar/i.test(n.name))assert(template.getObjectByName(n.name));});
  console.log(model,before.draws,after.draws,after.tris);
 }
}
check();
