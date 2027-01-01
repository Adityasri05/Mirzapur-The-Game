import * as THREE from 'three';

// Keep the base geometry and finish identity for cross-tile batching.
// The local clones can be released as soon as a streaming cell changes LOD.
export const paintedCells=new WeakMap<THREE.Mesh,{geometry:THREE.BufferGeometry;key:string}>();

// A late-loading vehicle swaps its placeholder for a GLB. Its entire
// branch must keep inheriting the placement transform after the swap.
export function visitRigid(node:THREE.Object3D,visit:(o:THREE.Object3D)=>void){
  if(!node.visible||node.userData.animated)return;
  visit(node);
  for(const child of node.children)visitRigid(child,visit);
}

// Only use on rigid scenery. Keep React's meshes mounted so changing the
// district LOD or lighting can restore the originals and rebuild the batches.
export function batchScenery(root: THREE.Group, cellSize = 30, staticTown = false) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const buckets = new Map<string, THREE.Mesh[]>();
  const batches: THREE.InstancedMesh[] = [];
  const frozen: THREE.Object3D[] = [];
  const fixedWorld: THREE.Object3D[] = [];
  const packed: THREE.BufferGeometry[] = [];
  const owned: THREE.MeshStandardMaterial[] = [];
  const hidden: THREE.Object3D[] = [];
  const position = new THREE.Vector3();
  // Camera culling may have hidden the entire tile at a detail transition.
  // Respect intentionally hidden descendants while preparing the next view.
  const wasVisible=root.visible;
  root.visible=true;
  visitRigid(root,(node) => {
    if (node.matrixWorldAutoUpdate) {
      node.matrixWorldAutoUpdate = false;
      fixedWorld.push(node);
    }
    if (node.matrixAutoUpdate) {
      node.matrixAutoUpdate = false;
      frozen.push(node);
    }
    if (!(node instanceof THREE.Mesh) || node instanceof THREE.InstancedMesh ||
        node instanceof THREE.SkinnedMesh || Array.isArray(node.material) ||
        node.material.transparent || !node.visible || node.children.length) return;
    position.setFromMatrixPosition(node.matrixWorld);
    // Preserve local frustum culling rather than making a city-wide batch.
    // Plain opaque finishes differing only in paint can share a draw call.
    const m = node.material;
    // Keep all texture and sampling state identical. Pass varying PBR values
    // per instance instead of making a draw call for each paint finish.
    const paint = m.type === 'MeshStandardMaterial' && !m.emissiveMap && !m.envMap &&
      !m.bumpMap && !m.alphaMap && !m.lightMap && !m.displacementMap && !m.vertexColors &&
      !m.polygonOffset && !m.flatShading && !m.wireframe && !m.emissive.getHex() &&
      !m.alphaTest && !m.clippingPlanes && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
    const finish = paint
      ? ['paint',m.map?.id,m.normalMap?.id,m.normalScale.x,m.normalScale.y,m.normalMapType,
          m.roughnessMap?.id,m.metalnessMap?.id,m.aoMap?.id,m.aoMapIntensity,
          m.side,m.depthWrite,m.depthTest,m.fog,m.envMapIntensity,m.toneMapped].join(':')
      : m.id;
    const key = [node.geometry.id, finish, node.castShadow, node.receiveShadow,
      node.renderOrder, Math.floor(position.x / cellSize), Math.floor(position.z / cellSize)].join('/');
    const bucket = buckets.get(key);
    if (bucket) bucket.push(node);
    else buckets.set(key, [node]);
  });
  root.visible=wasVisible;
  const transform = new THREE.Matrix4();
  for (const [key,meshes] of buckets) {
    // Keep singletons cheap. Pass their original paint to the cross-cell
    // renderer so one-off colours do not force separate draws per block.
    if (meshes.length < 2) {
      if(key.includes('/paint:')){
        const mesh=meshes[0],m=mesh.material as THREE.MeshStandardMaterial;
        paintedCells.set(mesh,{geometry:mesh.geometry,key:key.split('/').slice(0,-2).join('/')+'/'+m.roughness+':'+m.metalness});
      }
      continue;
    }
    const first = meshes[0];
    const colored = meshes.some(mesh => mesh.material !== first.material);
    let material = first.material;
    let geometry = first.geometry;
    if (colored) {
      const neutral = (first.material as THREE.MeshStandardMaterial).clone();
      neutral.color.set(0xffffff);
      if(meshes.some(mesh=>{
        const m=mesh.material as THREE.MeshStandardMaterial;
        return m.roughness!==neutral.roughness||m.metalness!==neutral.metalness;
      })){
        geometry=geometry.clone();
        packed.push(geometry);
        const finish=new THREE.InstancedBufferAttribute(new Float32Array(meshes.length*2),2);
        meshes.forEach((mesh,i)=>{
          const m=mesh.material as THREE.MeshStandardMaterial;
          finish.setXY(i,m.roughness,m.metalness);
        });
        geometry.setAttribute('surfaceFinish',finish);
        neutral.onBeforeCompile=shader=>{
          shader.vertexShader='attribute vec2 surfaceFinish; varying vec2 vFinish;\n'+
            shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vFinish=surfaceFinish;');
          shader.fragmentShader='varying vec2 vFinish;\n'+shader.fragmentShader
            .replace('#include <roughnessmap_fragment>',THREE.ShaderChunk.roughnessmap_fragment.replace('= roughness;', '= vFinish.x;'))
            .replace('#include <metalnessmap_fragment>',THREE.ShaderChunk.metalnessmap_fragment.replace('= metalness;', '= vFinish.y;'));
        };
      }
      owned.push(neutral);
      material = neutral;
    }
    const batch = new THREE.InstancedMesh(geometry, material, meshes.length);
    if(key.includes("/paint:")){
      const groupKey=key.split('/').slice(0,-2).join('/');
      // Shaders without per-instance surfaceFinish still use uniform roughness.
      const surface=first.material as THREE.MeshStandardMaterial;
      const finish=geometry.hasAttribute('surfaceFinish')?'packed':
        [surface.roughness,surface.metalness].join(':');
      paintedCells.set(batch,{geometry:first.geometry,key:groupKey+'/'+finish});
    }
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.renderOrder = first.renderOrder;
    meshes.forEach((mesh, index) => {
      if (colored) batch.setColorAt(index, (mesh.material as THREE.MeshStandardMaterial).color);
      batch.setMatrixAt(index, transform.multiplyMatrices(inverse, mesh.matrixWorld));
      mesh.visible = false;
      hidden.push(mesh);
    });
    root.add(batch);
    batches.push(batch);
  }
  // The renderer still visits the ancestors of every hidden source mesh.
  // Prune only static branches whose entire contents moved into batches.
  function prune(group:THREE.Object3D){
    for(const child of group.children){
      if(!child.visible || !child.children.length || child.userData.animated)continue;
      prune(child);
      if(child instanceof THREE.Group && child.children.every(c=>!c.visible && hiddenSet.has(c))){
        child.visible=false;
        hiddenSet.add(child);
        hidden.push(child);
      }
    }
  }
  const hiddenSet=new Set(hidden);
  prune(root);
  // All descendants are rigid and already in world space. Avoid walking
  // thousands of hidden originals in each camera, shadow and reflection pass.
  for (const batch of batches) batch.updateMatrixWorld(true);
  const update = root.updateMatrixWorld;
  const moving=fixedWorld.flatMap(parent=>parent.children.filter(c=>c.userData.animated));
  // Town and chunk roots are rigid. Animated subtrees keep their world updates.
  if (staticTown || root.name.startsWith('chunk_vis_')) root.updateMatrixWorld = () => {
    for(const object of moving)object.updateMatrixWorld(true);
  };
  return () => {
    for(const group of buckets.values())if(group.length===1)paintedCells.delete(group[0]);
    root.updateMatrixWorld = update;
    for (const batch of batches) {
      batch.removeFromParent();
      batch.dispose();
    }
    for(const geometry of packed)geometry.dispose();
    for (const material of owned) material.dispose();
    for (const node of fixedWorld) node.matrixWorldAutoUpdate = true;
    for (const mesh of hidden) mesh.visible = true;
    for (const node of frozen) node.matrixAutoUpdate = true;
  };
}
