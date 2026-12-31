import * as THREE from 'three';

type Source={key:string;matrices:Float32Array;mesh:THREE.Mesh};
type Pool={draw:THREE.InstancedMesh;items:Source[];used:number;count:number;dirty:boolean;idle:number};

// Chunk transforms are frozen at mount. Retain the exact per-object matrices,
// including rotations, rather than rebuilding them on the render thread.
export function streetSource(mesh:THREE.Mesh):Source|undefined{
  const mat=mesh.material;
  if(Array.isArray(mat)||mat.transparent||mat.onBeforeCompile!==THREE.Material.prototype.onBeforeCompile||
     mesh.morphTargetInfluences||mesh.matrixWorld.determinant()<=0)return;
  const inst=mesh instanceof THREE.InstancedMesh?mesh:null;
  if(inst&&(inst.instanceColor||inst.morphTexture||inst.count===0))return;
  const matrices=new Float32Array(16*(inst?.count??1));
  if(inst){
    const m=new THREE.Matrix4();
    for(let i=0;i<inst.count;i++){
      inst.getMatrixAt(i,m);
      m.premultiply(inst.matrixWorld).toArray(matrices,i*16);
    }
  }else mesh.matrixWorld.toArray(matrices);
  return {mesh,matrices,key:[mesh.geometry.id,mat.id,mesh.renderOrder,+mesh.castShadow,+mesh.receiveShadow,mesh.layers.mask].join('/')};
}

// Batch only identical opaque geometry/material pairs. Visibility is still
// decided per source by the frustum and wall tests, before adding instances.
export class StreetBatches extends THREE.Group{
  private pools=new Map<string,Pool>();
  private allocate(mesh:THREE.Mesh,n:number){
    const draw=new THREE.InstancedMesh(mesh.geometry,mesh.material,Math.max(8,THREE.MathUtils.ceilPowerOfTwo(n)));
    draw.castShadow=mesh.castShadow;
    draw.receiveShadow=mesh.receiveShadow;
    draw.layers.mask=mesh.layers.mask;
    draw.renderOrder=mesh.renderOrder;
    draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.add(draw);
    return draw;
  }
  submit(source:Source){
    const {key,mesh,matrices}=source;
    let pool=this.pools.get(key);
    if(!pool){
      pool={draw:this.allocate(mesh,matrices.length/16),items:[],used:0,count:0,dirty:true,idle:0};
      this.pools.set(key,pool);
    }
    if(pool.items[pool.used]!==source){
      pool.items[pool.used]=source;
      pool.dirty=true;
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
          this.remove(p.draw);
          p.draw.dispose();
          this.pools.delete(key);
        }
        continue;
      }
      if(p.count>p.draw.instanceMatrix.count){
        this.remove(p.draw);p.draw.dispose();
        p.draw=this.allocate(p.items[0].mesh,p.count);
        p.dirty=true;
      }
      p.draw.visible=true;
      if(p.dirty||p.items.length!==p.used){
        p.items.length=p.used;
        let offset=0;
        for(const s of p.items){
          p.draw.instanceMatrix.array.set(s.matrices,offset);
          offset+=s.matrices.length;
        }
        p.draw.count=p.count;
        // A previously visible group can move entirely behind the camera.
        // Refit only when membership changes, including shadow-only casters.
        p.draw.computeBoundingSphere();
        p.draw.instanceMatrix.needsUpdate=true;
      }
      p.dirty=false;p.idle=p.used=p.count=0;
    }
  }
  dispose(){
    for(const p of this.pools.values())p.draw.dispose();
    this.clear();
    this.pools.clear();
  }
}
