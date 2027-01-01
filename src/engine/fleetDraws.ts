import * as THREE from 'three';

type Pool={
  parts:Set<THREE.Mesh>;
  draw?:THREE.InstancedMesh;
  mirrored:boolean;
};

// Render shared GLB parts together, after physics and animation have updated
// their world transforms. Unique paint, lamps and transparent glass stay on
// their original nodes. No changes to colliders or vehicle simulation.
class FleetDraws {
  private pools=new Map<string,Pool>();
  private view=new THREE.Frustum();
  private projection=new THREE.Matrix4();
  private matrix=new THREE.Matrix4();
  private original:THREE.Scene['onBeforeRender'];
  private users=0;
  constructor(private scene:THREE.Scene){
    this.original=scene.onBeforeRender;
    scene.onBeforeRender=(...args)=>{
      this.original.apply(scene,args);
      this.update(args[2]);
    };
  }
  add(root:THREE.Object3D,unique:Set<THREE.Material>){
    const entries:{key:string;mesh:THREE.Mesh}[]=[];
    root.updateWorldMatrix(true,true);
    root.traverseVisible(mesh=>{
      if(!(mesh instanceof THREE.Mesh)||mesh.children.length||mesh instanceof THREE.SkinnedMesh||
        mesh instanceof THREE.InstancedMesh||mesh.morphTargetInfluences||Array.isArray(mesh.material)||
        mesh.material.transparent||unique.has(mesh.material))return;
      const mirrored=mesh.matrixWorld.determinant()<0;
      const key=[mesh.geometry.id,mesh.material.id,+mirrored,+mesh.castShadow,+mesh.receiveShadow,mesh.renderOrder,mesh.layers.mask].join('/');
      let pool=this.pools.get(key);
      if(!pool){
        pool={parts:new Set(),mirrored};
        this.pools.set(key,pool);
      }
      pool.parts.add(mesh);
      entries.push({key,mesh});
    });
    this.users++;
    return ()=>{
      for(const {key,mesh} of entries){
        mesh.visible=true;
        const pool=this.pools.get(key)!;
        pool.parts.delete(mesh);
        if(!pool.parts.size){
          if(pool.draw){pool.draw.removeFromParent();pool.draw.dispose()}
          this.pools.delete(key);
        }
      }
      if(!--this.users){
        this.scene.onBeforeRender=this.original;
        fleets.delete(this.scene);
      }
    };
  }
  private update(camera:THREE.Camera){
    // A nested mirror pass must see the same instances as the primary camera.
    const multiView=!!this.scene.userData.hasRiverReflection;
    this.view.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const pool of this.pools.values()){
      if(pool.parts.size===1){
        if(pool.draw)pool.draw.visible=false;
        for(const part of pool.parts)part.visible=true;
        continue;
      }
      let count=0,dirty=false;
      for(const part of pool.parts){
        part.visible=false;
        let parent=part.parent;
        while(parent&&parent!==this.scene&&parent.visible)parent=parent.parent;
        if(parent!==this.scene)continue;
        // Off-camera shadow casters remain on their original nodes. Three
        // then tests them against the light camera without drawing them in
        // the main pass or enlarging the visible vehicle batch.
        if(!multiView&&part.frustumCulled&&!this.view.intersectsObject(part)){
          part.visible=part.castShadow;
          continue;
        }
        if(!pool.draw||pool.draw.instanceMatrix.count<pool.parts.size){
          if(pool.draw){pool.draw.removeFromParent();pool.draw.dispose()}
          const draw=new THREE.InstancedMesh(part.geometry,part.material,Math.max(8,THREE.MathUtils.ceilPowerOfTwo(pool.parts.size)));
          draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          draw.castShadow=part.castShadow;
          draw.receiveShadow=part.receiveShadow;
          draw.renderOrder=part.renderOrder;
          draw.layers.mask=part.layers.mask;
          draw.frustumCulled=false;
          // Three does not support reflections in individual instance matrices.
          // Move the reflection to the draw node for correct triangle winding.
          if(pool.mirrored)draw.scale.x=-1;
          this.scene.add(draw);
          draw.updateMatrixWorld(true);
          pool.draw=draw;
        }
        this.matrix.copy(part.matrixWorld);
        if(pool.mirrored){
          const e=this.matrix.elements;
          e[0]*=-1;e[4]*=-1;e[8]*=-1;e[12]*=-1;
        }
        // Parked vehicles share many unchanged buffers. Compare at GPU
        // precision so rounding does not force a new upload every frame.
        if(!dirty){
          const buffer=pool.draw.instanceMatrix.array;
          for(let i=0;i<16;i++){
            if(buffer[count*16+i]!==Math.fround(this.matrix.elements[i])){dirty=true;break}
          }
        }
        if(dirty)pool.draw.setMatrixAt(count,this.matrix);
        count++;
      }
      if(pool.draw){
        pool.draw.visible=count>0;
        pool.draw.count=count;
        pool.draw.frustumCulled=multiView;
        if(count&&multiView)pool.draw.computeBoundingSphere();
        if(count&&dirty)pool.draw.instanceMatrix.needsUpdate=true;
      }
    }
  }
}
const fleets=new WeakMap<THREE.Scene,FleetDraws>();
export function registerVehicle(scene:THREE.Scene,root:THREE.Object3D,unique:Set<THREE.Material>){
  let owner=root.parent;
  while(owner&&owner.name!=='vehicle_fleet_system'&&owner.name!=='traffic_simulation_system')owner=owner.parent;
  if(!owner)return;
  let fleet=fleets.get(scene);
  if(!fleet){fleet=new FleetDraws(scene);fleets.set(scene,fleet)}
  return fleet.add(root,unique);
}
