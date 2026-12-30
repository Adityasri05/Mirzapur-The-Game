import * as THREE from 'three';

// Only use on rigid scenery. Keep React's meshes mounted so changing the
// district LOD or lighting can restore the originals and rebuild the batches.
export function batchScenery(root: THREE.Group, cellSize = 30) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const buckets = new Map<string, THREE.Mesh[]>();
  const batches: THREE.InstancedMesh[] = [];
  const frozen: THREE.Object3D[] = [];
  const fixedWorld: THREE.Object3D[] = [];
  const owned: THREE.MeshStandardMaterial[] = [];
  const hidden: THREE.Mesh[] = [];
  const position = new THREE.Vector3();
  // Camera culling may have hidden the entire tile at a detail transition.
  // Respect intentionally hidden descendants while preparing the next view.
  const wasVisible=root.visible;
  root.visible=true;
  root.traverseVisible((node) => {
    if(node.userData.animated)return;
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
    const paint = m.type === 'MeshStandardMaterial' && !m.map && !m.normalMap &&
      !m.roughnessMap && !m.metalnessMap && !m.aoMap && !m.emissiveMap && !m.envMap &&
      !m.bumpMap && !m.alphaMap && !m.lightMap && !m.displacementMap && !m.vertexColors &&
      !m.polygonOffset && !m.flatShading && !m.wireframe && !m.emissive.getHex() &&
      m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
    const finish = paint
      ? ['paint', m.roughness, m.metalness, m.side, m.depthWrite, m.depthTest, m.fog, m.envMapIntensity].join(':')
      : m.id;
    const key = [node.geometry.id, finish, node.castShadow, node.receiveShadow,
      node.renderOrder, Math.floor(position.x / cellSize), Math.floor(position.z / cellSize)].join('/');
    const bucket = buckets.get(key);
    if (bucket) bucket.push(node);
    else buckets.set(key, [node]);
  });
  root.visible=wasVisible;
  const transform = new THREE.Matrix4();
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const first = meshes[0];
    const colored = meshes.some(mesh => mesh.material !== first.material);
    let material = first.material;
    if (colored) {
      const neutral = (first.material as THREE.MeshStandardMaterial).clone();
      neutral.color.set(0xffffff);
      owned.push(neutral);
      material = neutral;
    }
    const batch = new THREE.InstancedMesh(first.geometry, material, meshes.length);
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
  // All descendants are rigid and already in world space. Avoid walking
  // thousands of hidden originals in each camera, shadow and reflection pass.
  for (const batch of batches) batch.updateMatrixWorld(true);
  const update = root.updateMatrixWorld;
  if (root.name.startsWith('chunk_vis_')) root.updateMatrixWorld = () => {};
  return () => {
    root.updateMatrixWorld = update;
    for (const batch of batches) {
      batch.removeFromParent();
      batch.dispose();
    }
    for (const material of owned) material.dispose();
    for (const node of fixedWorld) node.matrixWorldAutoUpdate = true;
    for (const mesh of hidden) mesh.visible = true;
    for (const node of frozen) node.matrixAutoUpdate = true;
  };
}
