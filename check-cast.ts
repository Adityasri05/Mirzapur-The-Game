import {portrait,portraitFinish,belowJaw} from './src/systems/portrait';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {importedHead,skinBody} from './src/systems/castGeometry';
import {getSharedHumanAssetBank} from './src/systems/humanModelBuilder';
import {driverRig,poseLimb} from './src/systems/bipedIK';
import {VEHICLE_MODELS} from './src/data/vehicleModels';

// Decode geometry and clips in Node. Browser tests cover KTX2 and materials.
if(!globalThis.ProgressEvent)Object.assign(globalThis,{ProgressEvent:class{}});
for(const name of ['walker','crowd','elder','hiker','chai_counter']){
 const b=readFileSync('public/assets/models/'+name+'.glb');
 assert.equal(b.readUInt32LE(8),b.length);
 const len=b.readUInt32LE(12),json=JSON.parse(b.toString('utf8',20,20+len));
 json.buffers[0].uri='data:application/octet-stream;base64,'+b.subarray(28+len).toString('base64');
 delete json.images;delete json.textures;delete json.materials;
 for(const mesh of json.meshes)for(const p of mesh.primitives)delete p.material;
 const asset=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(JSON.stringify(json),'');
 asset.scene.updateMatrixWorld(true);
 const parts:THREE.Mesh[]=[];
 asset.scene.traverse(o=>{if(o instanceof THREE.Mesh)parts.push(o)});
 const tris=parts.reduce((n,p)=>n+(p.geometry.index?.count??p.geometry.attributes.position.count)/3,0);
 if(name==='chai_counter'){
   assert.equal(parts.length,10);assert.equal(tris,7076);
   console.log(name,tris,new THREE.Box3().setFromObject(asset.scene).getSize(new THREE.Vector3()).toArray());
   continue;
 }
 const mesh=parts[0];
 assert(mesh instanceof THREE.SkinnedMesh);
 const joints=new Set(mesh.skeleton.bones.map(b=>b.name));
 for(const joint of ['hips','spine','chest','head','eye_L','eye_R','jaw',
   ...['shoulder','upperarm','forearm','hand','thigh','calf','foot'].flatMap(j=>[j+'_L',j+'_R'])]){
   assert(joints.has(joint),name+' missing '+joint);
 }
 for(const clip of ['idle','look_around','walk','wave'])assert(asset.animations.some(a=>a.name===clip&&a.duration>0));
 for(let i=0;i<4;i++){
   const shape=importedHead(mesh,i);
   assert.equal(shape,importedHead(mesh,i));
   const a=shape.attributes.position,b=mesh.geometry.attributes.position;
   const v=new THREE.Vector3(),w=new THREE.Vector3();
   let moved=0;
   for(let j=0;j<a.count;j++){
     const d=v.fromBufferAttribute(a,j).distanceTo(w.fromBufferAttribute(b,j));
     assert(Number.isFinite(d)&&d<.02);
     if(d>.0002)moved++;
   }
   assert(moved>5 && moved<a.count*.4,name+' '+moved);
   for(const attr of ['skinWeight','skinIndex','uv'])assert.deepEqual(shape.attributes[attr].array,mesh.geometry.attributes[attr].array);
 }
 if(name==='walker'){
   const joint=mesh.skeleton.bones.findIndex(b=>b.name==='head');
   const body=belowJaw(importedHead(mesh,0),mesh.skeleton.boneInverses[joint].clone().multiply(mesh.bindMatrix));
   assert(body.index!.count<mesh.geometry.index!.count);
   assert.deepEqual(body.attributes.skinIndex.array,mesh.geometry.attributes.skinIndex.array);
 }
 // Identical source rig, two independent playback clocks.
 const a=clone(asset.scene),second=clone(asset.scene);
 const walk=asset.animations.find(clip=>clip.name==='walk')!;
 const left=new THREE.AnimationMixer(a),right=new THREE.AnimationMixer(second);
 left.clipAction(walk).play();right.clipAction(walk).play();
 left.update(.18);right.update(.49);
 const legA=a.getObjectByName('thigh_L')!,legB=second.getObjectByName('thigh_L')!;
 assert(legA.quaternion.angleTo(legB.quaternion)>.001);
 const old=legB.quaternion.clone();
 left.update(.12);assert(legB.quaternion.equals(old));
 const pose=driverRig(asset.scene);
 const lengths=new THREE.Vector3(),target=new THREE.Vector3();
 const worst={hand:0,foot:0};
 for(const [id,seat] of Object.entries(VEHICLE_MODELS)){
   const actor=asset.scene,dimensions=new THREE.Vector3(...seat.scale);
   actor.scale.set(1.04,1.02,1.04);
   for(const {bone,rotation} of pose.rest)bone.quaternion.copy(rotation);
   pose.hips.position.set(...seat.saddle).multiply(dimensions).divide(actor.scale);
   pose.spine.rotateX(seat.straddle?.22:id==='truck'?.135:.07);
   actor.updateMatrixWorld(true);
   for(const side of [-1,1]){
     const arm=side===1?pose.leftGrip:pose.rightGrip;
     const leg=side===1?pose.leftLeg:pose.rightLeg;
     for(const limb of [arm,leg]){
       const hand=limb===arm;
       target.set(...(hand?seat.control:seat.pedals));
       if(hand)target.x+=side*seat.controlWidth;
       target.multiply(dimensions);
       if(!hand)target.x+=side*seat.pedalWidth;
       pose.target.copy(target).divide(actor.scale);
       pose.pole.copy(pose.hips.position).add(new THREE.Vector3(side*(hand?.55:.25),hand?.12:0,hand?-.18:.65));
       poseLimb(actor,limb,pose.target,pose.pole);
       const error=limb[2].getWorldPosition(lengths).distanceTo(target);
       assert(Number.isFinite(error),name+id);
       const key=hand?'hand':'foot';
       worst[key]=Math.max(worst[key],error);
       if(error>.075)console.log(name,id,key,Math.round(error*1000),'mm');
     }
   }
 }
 assert(worst.hand<.015 && worst.foot<.015,name+' neutral grip or pedal outside tolerance');
 console.log('Max joint target distance in mm',Math.round(worst.hand*1000),Math.round(worst.foot*1000));
 console.log(name,tris,joints.size,'bones, four face profiles');
}
const bank=getSharedHumanAssetBank();
for(const gender of ['male','female'] as const)for(const lod of ['high','mid','low'] as const){
 const body=skinBody(bank,gender,lod,0);
 assert.equal(body.index!.count,[bank.core,bank.armL,bank.armR,bank.legL,bank.legR].reduce((sum,g)=>sum+g[gender][lod].index!.count,0));
}

for(const female of [true,false])for(let profile=0;profile<4;profile++){
 const full=portrait(female,profile);
 assert.equal(full,portrait(female,profile));
 assert(full.index!.count>portrait(female,profile,true).index!.count);
 for(const key of ['position','normal','color'])assert(full.attributes[key].array.every(Number.isFinite));
 assert.equal(full.attributes.position.count,full.morphAttributes.position![0].count);
 const a=new THREE.Mesh(full,portraitFinish),b=new THREE.Mesh(full,portraitFinish);
 a.morphTargetInfluences![0]=1;
 assert.equal(b.morphTargetInfluences![0],0);
 assert.notEqual(full,portrait(female,(profile+1)%4));
}
