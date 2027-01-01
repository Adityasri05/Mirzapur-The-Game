import {configureClothing} from './clothingShader';
import {applyRoadWetnessShader} from './materialRegistry';
import * as THREE from 'three';

// These feature combinations were cold on the first walk through Chowk
// and first visits to the rail, airport and helipad stops. Only the shader
// features matter here. The probes never enter the world or upload textures.
export function routePrograms(grass:THREE.Material){
  const group=new THREE.Group();
  const geometry=new THREE.BoxGeometry();
  const texture=new THREE.Texture();
  const materials:THREE.Material[]=[];
  function add(material:THREE.Material,mode:'single'|'batch'|'paint'){
    materials.push(material);
    if(mode==='single'){
      group.add(new THREE.Mesh(geometry,material));
      return;
    }
    const mesh=new THREE.InstancedMesh(geometry,material,1);
    if(mode==='paint')mesh.setColorAt(0,new THREE.Color());
    group.add(mesh);
  }
  const side=THREE.DoubleSide;
  const crowd=new THREE.MeshStandardMaterial({side,map:texture,roughnessMap:texture,metalnessMap:texture});
  geometry.computeBoundingBox();
  configureClothing(crowd,'#354358','#ffffff',geometry.boundingBox!,new THREE.Vector3(1,1,1));
  materials.push(crowd);
  group.add(new THREE.SkinnedMesh(geometry,crowd));
  add(new THREE.MeshPhysicalMaterial({side,map:texture,normalMap:texture,roughnessMap:texture,
    metalnessMap:texture,aoMap:texture,emissiveMap:texture,vertexColors:true}),'single');
  const normal={map:texture,normalMap:texture,side} as const;
  const road={normalMap:texture,aoMap:texture,roughnessMap:texture};
  const wet=new THREE.MeshStandardMaterial(road);
  applyRoadWetnessShader(wet);
  add(wet,'paint');
  const asphalt=new THREE.MeshStandardMaterial({...road,map:texture});
  applyRoadWetnessShader(asphalt);
  add(asphalt,'batch');
  add(new THREE.MeshStandardMaterial(road),'batch');
  add(new THREE.MeshStandardMaterial(road),'paint');
  const blades=grass.clone();
  blades.onBeforeCompile=grass.onBeforeCompile;
  add(blades,'paint');
  add(new THREE.MeshBasicMaterial({map:texture}),'single');
  add(new THREE.MeshBasicMaterial(),'paint');
  add(new THREE.MeshStandardMaterial({side}),'paint');
  add(new THREE.MeshStandardMaterial(normal),'batch');
  add(new THREE.MeshStandardMaterial(normal),'paint');
  add(new THREE.MeshStandardMaterial({...normal,roughnessMap:texture,metalnessMap:texture}),'paint');
  add(new THREE.MeshStandardMaterial({side,map:texture,roughnessMap:texture,metalnessMap:texture}),'batch');
  for(const mode of ['single','batch'] as const){
    add(new THREE.MeshPhysicalMaterial({side,clearcoat:1}),mode);
    add(new THREE.MeshStandardMaterial({side,normalMap:texture}),mode);
  }
  let disposed=false;
  return {group,async prepare(renderer:THREE.WebGLRenderer,camera:THREE.Camera,scene:THREE.Scene){
    await renderer.compileAsync(group,camera,scene);
    if(disposed||renderer.getContext().isContextLost())return;
    // Three defers attribute/uniform discovery to the first draw even for
    // linked programs. Resolve those tables now, without drawing a fake frame.
    for(const material of materials){
      const state=renderer.properties.get(material) as {currentProgram?:{getUniforms?:()=>unknown}};
      state.currentProgram?.getUniforms?.();
    }
  },dispose(){
    disposed=true;
    for(const node of group.children)if(node instanceof THREE.InstancedMesh)node.dispose();
    for(const material of materials)material.dispose();
    geometry.dispose();
    texture.dispose();
    group.clear();
  }};
}
