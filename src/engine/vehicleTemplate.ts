import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const templates = new WeakMap<THREE.Object3D, THREE.Object3D>();
// Keep moving subtrees intact. Combine rigid body panels once per imported
// model, before per-vehicle paint and lighting overrides are applied.
export function vehicleTemplate(source: THREE.Object3D) {
  const existing = templates.get(source);
  if (existing) return existing;
  const root = source.clone(true);
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map<string, THREE.Mesh[]>();
  root.traverseVisible(part => {
    if (!(part instanceof THREE.Mesh) || part.children.length || part instanceof THREE.SkinnedMesh ||
        Array.isArray(part.material) || part.material.transparent ||
        /glass|screen|decal|neon/i.test(part.material.name)) return;
    for (let n: THREE.Object3D | null=part; n && n!==root; n=n.parent) {
      if (/wheel|steer|fork|handlebar|kickstand|^door_(FL|L)$/i.test(n.name)) return;
    }
    const transform = new THREE.Matrix4().multiplyMatrices(inverse,part.matrixWorld);
    if (transform.determinant() <= 0) return;
    const geometry = part.geometry;
    const key = [part.material.uuid,!!geometry.index,...Object.keys(geometry.attributes).sort()].join('/');
    const group = groups.get(key);
    if (group) group.push(part);
    else groups.set(key,[part]);
  });
  for (const parts of groups.values()) {
    if (parts.length < 2) continue;
    const pieces = parts.map(part => {
      const geometry = part.geometry.clone();
      // glTF stores positions in normalized shorts. Baking panel transforms
      // directly into these wraps coordinates outside [-1,1] back into the car.
      for (const name of ['position', 'normal', 'tangent']) {
        const src = part.geometry.getAttribute(name);
        if (!src || (!src.normalized && src.array instanceof Float32Array)) continue;
        const floats = new THREE.Float32BufferAttribute(new Float32Array(src.count * src.itemSize), src.itemSize);
        for (let i = 0; i < src.count; i++) {
          floats.setXYZ(i, src.getX(i), src.getY(i), src.getZ(i));
          if (src.itemSize === 4) floats.setW(i, src.getW(i));
        }
        geometry.setAttribute(name, floats);
      }
      return geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,part.matrixWorld));
    });
    const merged = mergeGeometries(pieces);
    if (!merged) continue;
    root.add(new THREE.Mesh(merged,parts[0].material));
    for (const part of parts) part.removeFromParent();
  }
  templates.set(source,root);
  return root;
}

// This thin emissive lens has no thickness or refraction offset. Composite
// it over the existing colour buffer rather than rendering the entire world
// again into Three's transmission target when the first jeep enters view.
const lenses=new WeakMap<THREE.MeshPhysicalMaterial,THREE.MeshPhysicalMaterial>();
export function beaconLens(source:THREE.MeshPhysicalMaterial){
  let lens=lenses.get(source);
  if(!lens){
    lens=source.clone();
    lens.transparent=true;
    lens.opacity=1-source.transmission;
    lens.transmission=0;
    lens.depthWrite=false;
    lens.emissiveIntensity=source.emissiveIntensity/Math.max(.01,lens.opacity);
    lenses.set(source,lens);
  }
  return lens;
}
