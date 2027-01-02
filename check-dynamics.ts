import R from '@dimforge/rapier3d-compat';
import assert from 'node:assert/strict';
import {VEHICLE_SPECS} from './src/data/vehicles';
import {getVehicleCompoundColliders,GROUPS_NPC,GROUPS_WORLD,GROUPS_VEHICLE} from './src/engine/physicsGroups';
import {accelerate,roadKmh} from './src/systems/drive';

await R.init();
const old={motorcycle:[19.5,11.8,19.5],scooter:[13.8,9.2,17],auto:[13,7.4,14.5],sedan:[23,9.8,20],suv:[22,8.6,17.5],jeep:[19,9.4,16.5],pickup:[18,7.6,15],truck:[14.5,4.4,10.5]};
for(const spec of Object.values(VEHICLE_SPECS)){
  const cat=spec.category,p=spec.physics;
  function course(legacy:boolean, obstacle='', initial=0){
    const w=new R.World({x:0,y:-20,z:0});
    const b=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,.01,0).lockRotations().setCcdEnabled(true).setLinearDamping(.25).setAdditionalMass(p.mass));
    for(const box of getVehicleCompoundColliders(cat)){
      w.createCollider(R.ColliderDesc.cuboid(...box.halfExtents).setTranslation(...box.offset).setFriction(.14).setFrictionCombineRule(R.CoefficientCombineRule.Min).setCollisionGroups(GROUPS_VEHICLE),b);
    }
    w.createCollider(R.ColliderDesc.cuboid(10,1,800).setTranslation(0,-1,0).setCollisionGroups(GROUPS_WORLD));
    const pass=obstacle==='pass';
    const moving=obstacle==='moving'?w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,0,-14)):undefined;
    if(moving){
      w.createCollider(R.ColliderDesc.cuboid(.89,.42,2.14).setTranslation(0,.46,0).setCollisionGroups(GROUPS_VEHICLE),moving);
    }else if(pass){
      const side=Math.max(...getVehicleCompoundColliders(cat).map(c=>c.halfExtents[0]));
      w.createCollider(R.ColliderDesc.cuboid(.89,.42,2.14).setTranslation(side+.89+.18,.46,-10).setCollisionGroups(GROUPS_VEHICLE));
    }else if(obstacle){
      const wall=obstacle==='wall',person=obstacle==='person';
      const shape=wall?R.ColliderDesc.cuboid(4,1,.025):person?R.ColliderDesc.capsule(.42,.34):obstacle==='car'?R.ColliderDesc.cuboid(.89,.42,2.14):R.ColliderDesc.cuboid(.29,.45,.79);
      w.createCollider(shape.setTranslation(0,person?.85:.45,-10).setCollisionGroups(wall?GROUPS_WORLD:obstacle==='car'?GROUPS_VEHICLE:GROUPS_NPC));
    }
    const [cap,acc,brake]=old[cat];
    let speed=initial,v=initial,peak=0,start=0,dist=0;
    for(let i=0;i<3000;i++){
      if(!obstacle){
        speed=dist<400?(legacy?Math.min(cap,speed+acc/60):accelerate(speed,p,1/60,1)):Math.max(0,speed-(legacy?brake:p.braking)/60);
        v+=(speed-v)*(1-Math.exp(-(2.2+p.grip*9.5)/60));
      }
      b.setLinvel({x:0,y:b.linvel().y,z:-v},true);
      const prev=dist;
      if(moving)moving.setNextKinematicTranslation({x:0,y:0,z:-14+Math.min(6,(i+1)*.1)});
      w.step();
      dist=-b.translation().z;
      if(obstacle){
        if(pass && dist>16)break;
        if(moving)assert(dist < -moving.translation().z-1);
        else if(!pass)assert(dist<10,cat+' tunneled through '+obstacle);
        if(i>180)break;
      }else{
        if(dist>=400&&!start)start=dist;
        if(!start && i>60)peak=Math.max(peak,(dist-prev)*216);
        if(start && v<.12 && roadKmh(b.linvel())===0)break;
      }
    }
    w.free();
    if(pass)assert(dist>16);
    else if(obstacle)assert(dist>1 && dist<10);
    else assert(start && dist>start && v<.15);
    return [peak.toFixed(1),(dist-start).toFixed(1)];
  }
  const before=course(true),after=course(false);
  assert(+after[0]>+before[0]);
  for(const obstacle of ['wall','car','person','animal','moving','pass']) for(const v of [6,p.maxForwardSpeed])course(false,obstacle,v);
  console.log(cat,'km/h and brake metres',before,after,'10 contacts and 2 near misses passed');
}