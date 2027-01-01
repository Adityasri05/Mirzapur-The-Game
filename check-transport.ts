import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import {hulls,craftPose,blockedByCraft,gearIndices,gearLift,insideVehicle,sceneryVehicle} from './src/world/transportBodies';
import {GROUPS_NPC,GROUPS_PLAYER,GROUPS_VEHICLE,getVehicleCompoundColliders} from './src/engine/physicsGroups';
import {VEHICLE_SPECS} from './src/data/vehicles';
import {airportPoint,point,transit} from './src/world/transit';

async function test(){
  await R.init();
  type Box=number[];
  let tests=0;
  function approach(name:string,boxes:Box[],dx:number,dz:number,x=0,z=0,moving=false,actor:'player'|'npc'|'sedan'='player'){
    const world=new R.World({x:0,y:0,z:0});
    const target=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
    for(const [a,b,c,w,h,l] of boxes){
      world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,l/2).setTranslation(a,b,c).setCollisionGroups(GROUPS_VEHICLE),target);
    }
    const runner=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x-30*dx,.92,z-30*dz).lockRotations().enabledTranslations(true,false,true).setCcdEnabled(true));
    if(actor==='sedan'){
      for(const {halfExtents,offset} of getVehicleCompoundColliders('sedan')){
        world.createCollider(R.ColliderDesc.cuboid(...halfExtents)
          .setTranslation(offset[0],offset[1]-.92,offset[2]).setCollisionGroups(GROUPS_VEHICLE),runner);
      }
    }else{
      world.createCollider(R.ColliderDesc.capsule(.45,.35)
        .setCollisionGroups(actor==='npc'?GROUPS_NPC:GROUPS_PLAYER),runner);
    }
    for(let i=0;i<160;i++){
      if(moving)target.setNextKinematicTranslation({x:0,y:0,z:-i*.24});
      runner.setLinvel({x:16*dx,y:0,z:16*dz},true);
      world.step();
    }
    const p=runner.translation(),q=target.translation();
    assert((p.x-q.x-x)*dx+(p.z-q.z-z)*dz<-.32,name+' leaked '+JSON.stringify(p));
    tests++;
    world.free();
  }
  const all:Record<string,Box[]>={...hulls};
  for(const category of Object.keys(VEHICLE_SPECS) as (keyof typeof VEHICLE_SPECS)[]){
    all[category]=getVehicleCompoundColliders(category).map(b=>[...b.offset,...b.halfExtents.map(v=>v*2)]);
  }
  for(const [name,boxes] of Object.entries(all)){
    approach(name,boxes,0,1,0,0,false,'sedan');
    approach(name,boxes,1,0,0,0,false,'npc');
    for(const s of [-1,1]){
      approach(name,boxes,0,s);approach(name,boxes,s,0);
    }
  }
  approach('train in motion',hulls.rail,0,1,0,0,true);
  for(const sign of [-1,1]){
    approach('engine',hulls.air,0,1,sign*4.7);
    approach('coach',hulls.rail,0,1,sign*16);
  }
  assert.equal(gearIndices.length,3);
  assert.equal(gearLift(0),0);assert.equal(gearLift(20),1);
  const truck=sceneryVehicle({kind:'truck',x:326,z:-22,rotY:Math.PI/2})!;
  assert(insideVehicle(328,-22,truck)&&!insideVehicle(326,-25,truck));
  assert.equal(sceneryVehicle({kind:'lamp',x:0,z:0}),null);
  transit.time=0;
  for(const kind of ['rail','air','heli'] as const){
    const p=craftPose(kind,0);
    assert(blockedByCraft(p.x,p.z));
  }
  for(const p of [point(0,0,9),point(2,0,70),airportPoint(1,0,56)])assert(!blockedByCraft(p.x,p.z));
  console.log(tests,'Rapier collision approaches passed, boarding points clear');
}
void test();
