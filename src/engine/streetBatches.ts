import {paintedCells} from './batchScenery';
import * as THREE from 'three';

type Source={
  key:string;matrices:Float32Array;mesh:THREE.Mesh;
  paint?:{base:THREE.BufferGeometry;colors:Float32Array;finish?:Float32Array};
};
type Pool={draw:THREE.InstancedMesh;items:Source[];used:number;count:number;dirtyFrom:number;idle:number};

// Chunk transforms are frozen at mount. Retain the exact per-object matrices,
// including rotations, rather than rebuilding them on the render thread.
export function streetSource(mesh:THREE.Mesh):Source|undefined{
  const mat=mesh.material;
  const cell=paintedCells.get(mesh);
  if(Array.isArray(mat)||mat.transparent||(!cell&&!mat.userData.batchWetRoad&&mat.onBeforeCompile!==THREE.Material.prototype.onBeforeCompile)||
     mesh.morphTargetInfluences||mesh.matrixWorld.determinant()<=0)return;
  const inst=mesh instanceof THREE.InstancedMesh?mesh:null;
  if(inst&&((inst.instanceColor&&!cell)||inst.morphTexture||inst.count===0))return;
  const matrices=new Float32Array(16*(inst?.count??1));
  if(inst){
    const m=new THREE.Matrix4();
    for(let i=0;i<inst.count;i++){
      inst.getMatrixAt(i,m);
      m.premultiply(inst.matrixWorld).toArray(matrices,i*16);
    }
  }else mesh.matrixWorld.toArray(matrices);
  if(cell&&!inst?.instanceColor){
    const color=(mat as THREE.MeshStandardMaterial).color;
    const colors=new Float32Array(3*(inst?.count??1));
    for(let i=0;i<colors.length;i+=3)color.toArray(colors,i);
    return {mesh,matrices,key:cell.key+'/'+mesh.layers.mask,paint:{
      base:cell.geometry,colors
    }};
  }
  if(cell&&inst?.instanceColor){
    return {mesh,matrices,key:cell.key+'/'+mesh.layers.mask,paint:{
      base:cell.geometry,colors:inst.instanceColor.array as Float32Array,
      finish:inst.geometry.getAttribute('surfaceFinish')?.array as Float32Array|undefined,
    }};
  }
  return {mesh,matrices,key:[mesh.geometry.id,mat.id,mesh.renderOrder,+mesh.castShadow,+mesh.receiveShadow,mesh.layers.mask].join('/')};
}

// Batch only identical opaque geometry/material pairs. Visibility is still
// decided per source by the frustum and wall tests, before adding instances.
export class StreetBatches extends THREE.Group{
  private pools=new Map<string,Pool>();
  private release(draw:THREE.InstancedMesh){
    this.remove(draw);
    draw.dispose();
    if(draw.userData.ownedFinish){
      draw.geometry.dispose();
      (draw.material as THREE.Material).dispose();
    }
  }
  private allocate({mesh,paint}:Source,n:number){
    const size=Math.max(8,THREE.MathUtils.ceilPowerOfTwo(n));
    const geometry=paint?paint.base.clone():mesh.geometry;
    let material=mesh.material;
    if(paint){
      material=(mesh.material as THREE.Material).clone();
      (material as THREE.MeshStandardMaterial).color.set(0xffffff);
      material.onBeforeCompile=(mesh.material as THREE.Material).onBeforeCompile;
      if(paint.finish)geometry.setAttribute('surfaceFinish',
        new THREE.InstancedBufferAttribute(new Float32Array(size*2),2).setUsage(THREE.DynamicDrawUsage));
    }
    const draw=new THREE.InstancedMesh(geometry,material,size);
    if(paint){
      draw.userData.ownedFinish=true;
      draw.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(size*3),3).setUsage(THREE.DynamicDrawUsage);
    }
    draw.castShadow=mesh.castShadow;
    draw.receiveShadow=mesh.receiveShadow;
    draw.layers.mask=mesh.layers.mask;
    draw.renderOrder=mesh.renderOrder;
    draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.add(draw);
    return draw;
  }
  submit(source:Source){
    const {key,matrices}=source;
    let pool=this.pools.get(key);
    if(!pool){
      pool={draw:this.allocate(source,matrices.length/16),items:[],used:0,count:0,dirtyFrom:0,idle:0};
      this.pools.set(key,pool);
    }
    if(pool.items[pool.used]!==source){
      pool.items[pool.used]=source;
      pool.dirtyFrom=Math.min(pool.dirtyFrom,pool.count);
    }
    pool.used++;
    pool.count+=matrices.length/16;
  }
  flush(){
    for(const [key,p] of this.pools){
      if(!p.used){
        p.draw.visible=false;
        p.items.length=0;
        if(++p.idle>120){
          this.release(p.draw);
          this.pools.delete(key);
        }
        continue;
      }
      if(p.count>p.draw.instanceMatrix.count){
        this.release(p.draw);
        p.draw=this.allocate(p.items[0],p.count);
        p.dirtyFrom=0;
      }
      p.draw.visible=true;
      if(p.dirtyFrom<p.count||p.items.length!==p.used){
        p.items.length=p.used;
        const finish=p.draw.geometry.getAttribute('surfaceFinish');
        let offset=0;
        for(const s of p.items){
          // Entries before the first changed source already occupy the right slots.
          if(offset<p.dirtyFrom*16){offset+=s.matrices.length;continue;}
          p.draw.instanceMatrix.array.set(s.matrices,offset);
          if(s.paint){
            p.draw.instanceColor!.array.set(s.paint.colors,offset/16*3);
            if(s.paint.finish)finish.array.set(s.paint.finish,offset/16*2);
          }
          offset+=s.matrices.length;
        }
        if(p.dirtyFrom<p.count){
          uploadSuffix(p.draw.instanceMatrix,p.dirtyFrom,p.count);
          if(p.draw.instanceColor)uploadSuffix(p.draw.instanceColor,p.dirtyFrom,p.count);
          if(finish instanceof THREE.BufferAttribute)uploadSuffix(finish,p.dirtyFrom,p.count);
        }
        p.draw.count=p.count;
        // A previously visible group can move entirely behind the camera.
        // Refit only when membership changes, including shadow-only casters.
        p.draw.computeBoundingSphere();

      }
      p.dirtyFrom=Infinity;p.idle=p.used=p.count=0;
    }
  }
  dispose(){
    for(const p of this.pools.values())this.release(p.draw);
    this.clear();
    this.pools.clear();
  }
}

function uploadSuffix(attr:THREE.BufferAttribute,first:number,count:number){
  // Offscreen batches may still have a pending upload from the previous frame.
  // Merge that range so returning to view never exposes stale transforms.
  for(const range of attr.updateRanges)first=Math.min(first,range.start/attr.itemSize);
  attr.clearUpdateRanges();
  attr.addUpdateRange(first*attr.itemSize,(count-first)*attr.itemSize);
  attr.needsUpdate=true;
}
