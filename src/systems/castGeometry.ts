import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {NpcAppearance} from '../types/game';
import type {ModelLod,SharedHumanAssetBank} from './humanModelBuilder';

// Four bind-space profiles. Values are fractional widths and metre offsets.
// The socket centres, neck seam, UVs and skin weights stay on the original rig.
const profiles = [
  [.095,.022,.003,-.002,.002],
  [-.075,.057,-.003,.003,-.001],
  [.055,-.032,.006,.002,.003],
  [-.038,.016,-.002,-.003,.001],
] as const;
const variations = new WeakMap<THREE.BufferGeometry,Map<number,THREE.BufferGeometry>>();
export function faceIndex(appearance?:NpcAppearance,skin=''){
  if(appearance?.ageGroup==='senior')return 2;
  if(appearance?.hairStyle==='swept_back')return 0;
  let seed=0;
  for(const c of skin+(appearance?.hairStyle??'')+(appearance?.facialHair??''))seed=(seed*31+c.charCodeAt(0))|0;
  return seed&3;
}
function falloff(x:number){
  const t=Math.max(0,1-x*x);
  return t*t;
}
export function faceGeometry(source:THREE.BufferGeometry,index:number,head:THREE.Matrix4){
  let slots=variations.get(source);
  if(!slots){slots=new Map();variations.set(source,slots)}
  const hit=slots.get(index);
  if(hit)return hit;
  const [jaw,cheek,nose,chin,brow]=profiles[index];
  const result=source.clone();
  const pos=result.getAttribute('position');
  const inverse=head.clone().invert(),v=new THREE.Vector3();
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(head);
    const {x,y,z}=v;
    if(y<-.09||y>.11||Math.abs(x)>.107||z<.005)continue;
    const front=THREE.MathUtils.smoothstep(z,.005,.073);
    const lower=falloff((y+.036)/.054);
    const side=falloff((Math.abs(x)-.059)/.047);
    v.x+=x*front*(jaw*lower+cheek*side*falloff((y-.012)/.032));
    v.z+=front*(nose*falloff(x/.026)*falloff((y-.018)/.039)
      +chin*lower*falloff(x/.06)+brow*falloff((y-.076)/.023)*falloff(x/.077));
    v.applyMatrix4(inverse);
    pos.setXYZ(i,v.x,v.y,v.z);
  }
  result.computeBoundingBox();
  result.computeBoundingSphere();
  slots.set(index,result);
  return result;
}

export function importedHead(mesh:THREE.SkinnedMesh,index:number){
  const id=mesh.skeleton.bones.findIndex(b=>b.name==='head');
  if(id<0)return mesh.geometry;
  return faceGeometry(mesh.geometry,index,mesh.skeleton.boneInverses[id].clone().multiply(mesh.bindMatrix));
}

// One skin draw instead of five. Garments keep their own cloth shaders.
const bodies=new WeakMap<THREE.BufferGeometry,Map<number,THREE.BufferGeometry>>();
export function skinBody(bank:SharedHumanAssetBank,gender:'male'|'female',lod:ModelLod,index:number){
  const core=bank.core[gender][lod];
  let cache=bodies.get(core);
  if(!cache){cache=new Map();bodies.set(core,cache)}
  const hit=cache.get(index);
  if(hit)return hit;
  const headSpace=new THREE.Matrix4().makeScale(1,1,-1).multiply(new THREE.Matrix4().makeTranslation(0,-1.626,.015));
  const body=mergeGeometries([faceGeometry(core,index,headSpace),
    bank.armL[gender][lod],bank.armR[gender][lod],bank.legL[gender][lod],bank.legR[gender][lod]]);
  if(!body)throw new Error('Mismatched human skin attributes');
  cache.set(index,body);
  return body;
}
