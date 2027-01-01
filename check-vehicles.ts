import {Texture,Vector3,MeshPhysicalMaterial} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {beaconLens,vehicleTemplate} from './src/engine/vehicleTemplate';
import type {Object3D,Mesh} from 'three';
function stats(root:Object3D){
  let draws=0,tris=0;
  root.traverseVisible(o=>{
    const m=o as Mesh;
    if(m.isMesh){draws++;tris+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}
  });
  return {draws,tris};
}
// Compare vertex positions by finish, including the original node transforms.
// A matching triangle count alone cannot detect panels clipped by quantization.
function vertices(root:Object3D){
  root.updateMatrixWorld(true);
  const points=new Map<string,Vector3[]>();
  const visit=(object:Object3D)=>{
    const m=object as Mesh;
    if(!m.isMesh)return;
    const key=Array.isArray(m.material)?m.material.map(x=>x.uuid).join():m.material.uuid;
    const group=points.get(key)??[];
    points.set(key,group);
    const pos=m.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)group.push(new Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld));
  };
  root.traverseVisible(visit);
  return points;
}
function compare(source:Object3D,result:Object3D){
  const original=vertices(source),merged=vertices(result);
  for(const [key,points] of original){
    const after=merged.get(key)!;
    assert.equal(points.length,after.length);
    for(const axis of ['x','y','z'] as const){
      const a=points.map(p=>p[axis]).sort((a,b)=>a-b), b=after.map(p=>p[axis]).sort((a,b)=>a-b);
      for(let i=0;i<a.length;i++)assert(Math.abs(a[i]-b[i])<.00001,axis+' geometry moved: '+a[i]+' vs '+b[i]);
    }
  }
}
async function check(){
 for(const model of ['sedan','jeep','cruiser','suv','auto','pickup','scooter','truck']){
  const bytes=readFileSync('public/assets/models/'+model+'.glb');
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .register(()=>({name:'KHR_texture_basisu',loadTexture:()=>Promise.resolve(new Texture())})).parseAsync(Uint8Array.from(bytes).buffer,'');
  const template=vehicleTemplate(scene);
  let beacon=false;
  template.traverseVisible(n=>{
    if(!(n as Mesh).isMesh)return;
    const material=(n as Mesh).material;
    for(const m of Array.isArray(material)?material:[material]){
      if(!(m instanceof MeshPhysicalMaterial)||!m.transmission||/glass|screen/i.test(m.name))continue;
      assert.equal(m.name,'beacon');
      assert.equal(m.thickness,0);
      const lens=beaconLens(m);
      assert.equal(lens.transmission,0);
      assert.equal(lens.opacity,1-m.transmission);
      assert(lens.color.equals(m.color)&&lens.emissive.equals(m.emissive));
      assert.equal(lens.roughness,m.roughness);
      assert.equal(lens,beaconLens(m));
      beacon=true;
    }
  });
  if(model==='jeep')assert(beacon);
  const before=stats(scene),after=stats(template);
  compare(scene,template);
  assert.equal(before.tris,after.tris);
  assert(after.draws<=before.draws);
  scene.traverse(n=>{if(/wheel|kickstand|^door_(FL|L)$|fork|handlebar/i.test(n.name))assert(template.getObjectByName(n.name));});
  console.log(model,before.draws,after.draws,after.tris);
 }
}
check();

import {registerVehicle} from './src/engine/fleetDraws';
import {Group,Scene,PerspectiveCamera,Mesh as TestMesh,BoxGeometry,MeshStandardMaterial,InstancedMesh,Matrix4} from 'three';
import type {WebGLRenderer} from 'three';
function fleetCheck(mirror:boolean){
  const scene=new Scene(),owner=new Group(),camera=new PerspectiveCamera(70,1,.1,90);
  const initial=scene.onBeforeRender;
  owner.name='traffic_simulation_system';
  scene.add(owner);
  const metal=new MeshStandardMaterial(), glass=new MeshStandardMaterial({transparent:true});
  const geo=new BoxGeometry();
  const rigs=[-2,2].map(x=>{
    const rig=new Group();
    rig.position.set(x,0,-10);
    rig.scale.x=mirror?-1:1;
    owner.add(rig);
    const wheel=new TestMesh(geo,metal),windowPane=new TestMesh(geo,glass);
    rig.add(wheel,windowPane);
    wheel.position.x=.72;
    const release=registerVehicle(scene,rig,new Set())!;
    return {rig,wheel,windowPane,release};
  });
  function frame(){
    scene.updateMatrixWorld(true);
    scene.onBeforeRender({} as WebGLRenderer,scene,camera,geo,metal,null as never);
  }
  frame();
  const draw=scene.children.find(c=>c instanceof InstancedMesh) as InstancedMesh;
  assert.equal(draw.count,2);
  const oldVersion=draw.instanceMatrix.version;
  frame();assert.equal(draw.instanceMatrix.version,oldVersion);
  rigs[0].wheel.rotation.z=.92;
  rigs[0].rig.position.z=-16;
  frame();
  for(const [index,{wheel,windowPane}] of rigs.entries()){
    assert(!wheel.visible&&windowPane.visible);
    const matrix=new Matrix4();
    draw.getMatrixAt(index,matrix);
    assert(matrix.determinant()>0);
    matrix.premultiply(draw.matrixWorld);
    matrix.elements.forEach((v,i)=>assert(Math.abs(v-wheel.matrixWorld.elements[i])<1e-5));
  }
  rigs[0].rig.position.x=200;rigs[0].wheel.castShadow=true;
  frame();assert.equal(draw.count,1);assert(rigs[0].wheel.visible);
  rigs[0].rig.visible=false;
  frame();assert.equal(draw.count,1);
  rigs[0].release();frame();
  assert(rigs[1].wheel.visible&&!draw.visible);
  rigs[1].release();
  assert.equal(scene.children.length,1);
  assert.equal(scene.onBeforeRender,initial);
  geo.dispose();metal.dispose();glass.dispose();
}
fleetCheck(true);fleetCheck(false);
console.log('Vehicle wheel, mirror, visibility, glass and cleanup checks passed');
