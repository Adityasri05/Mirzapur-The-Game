import * as THREE from 'three';

// Only use on rigid scenery. Keep React's meshes mounted so changing the
// district LOD or lighting can restore the originals and rebuild the batches.
export function batchScenery(root: THREE.Group, cellSize = 30) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const buckets = new Map<string, THREE.Mesh[]>();
  const batches: THREE.InstancedMesh[] = [];
  const frozen: THREE.Object3D[] = [];
  const hidden: THREE.Mesh[] = [];
  const position = new THREE.Vector3();
  root.traverse((node) => {
    if (node.matrixAutoUpdate) {
      node.matrixAutoUpdate = false;
      frozen.push(node);
    }
    if (!(node instanceof THREE.Mesh) || node instanceof THREE.InstancedMesh ||
        node instanceof THREE.SkinnedMesh || Array.isArray(node.material) ||
        node.material.transparent || !node.visible || node.children.length) return;
    position.setFromMatrixPosition(node.matrixWorld);
    // Preserve local frustum culling rather than making a city-wide batch.
    const key = [node.geometry.id, node.material.id, node.castShadow, node.receiveShadow,
      node.renderOrder, Math.floor(position.x / cellSize), Math.floor(position.z / cellSize)].join('/');
    const bucket = buckets.get(key);
    if (bucket) bucket.push(node);
    else buckets.set(key, [node]);
  });
  const transform = new THREE.Matrix4();
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const first = meshes[0];
    const batch = new THREE.InstancedMesh(first.geometry, first.material, meshes.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.renderOrder = first.renderOrder;
    meshes.forEach((mesh, index) => {
      batch.setMatrixAt(index, transform.multiplyMatrices(inverse, mesh.matrixWorld));
      mesh.visible = false;
      hidden.push(mesh);
    });
    root.add(batch);
    batches.push(batch);
  }
  return () => {
    for (const batch of batches) {
      batch.removeFromParent();
      batch.dispose();
    }
    for (const mesh of hidden) mesh.visible = true;
    for (const node of frozen) node.matrixAutoUpdate = true;
  };
}
