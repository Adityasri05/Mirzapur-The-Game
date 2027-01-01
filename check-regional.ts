import {immersionAt} from './src/world/roadNetwork';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {approachRadius,airportPoint,air,commuter,houses,point,service,period,dwell,visiting,radius,family} from './src/world/transit';
import {nearbyHome} from './src/world/homeDoors';
import {WORLD_CONFIG} from './src/world/worldConfig';
import {FAST_TRAVEL_POINTS} from './src/data/fastTravel';
const bridgeX=-Math.sqrt(approachRadius**2-556**2);
assert.equal(immersionAt(bridgeX,-556),0);
assert.equal(immersionAt(bridgeX+20,-556),1);
for(let n=0;n<8;n++){
  const start=n*period;
  for(const airport of [true,false]){
    const from=airport?1:0,to=airport?3:1;
    const board=commuter(start+8,airport,from,1),exit=commuter(start+period+2,airport,to,1);
    assert(board.visible&&exit.visible&&board.boarding&&!exit.boarding);
    assert.equal(board.vehicle,exit.vehicle);
  }
  for(let i=0;i<4;i++){
    const v=service(start,i),next=service(start+period,i);
    assert.equal(v.stop,(n+i)%4);
    assert.deepEqual({x:v.x,z:v.z},point(v.stop));
    assert.equal(next.stop,(v.stop+1)%4);
    assert.equal(service(start+dwell,i).parked,false);
    assert.equal(service(start+dwell-.01,i).parked,true);
    const p=service(start+period-.01,i);
    assert(Math.hypot(next.x-p.x,next.z-p.z)<.01);
  }
  for(let id=0;id<2;id++){
    const plane=air(start,id),next=air(start+period,id);
    assert.equal(plane.stop+next.stop,4);
    assert.equal(plane.y,0);
    assert(Math.abs(plane.pitch)+Math.abs(plane.bank)<.0001);
    const touchdown=air(start+period-.01,id);
    assert(Math.hypot(touchdown.x-next.x,touchdown.z-next.z)<.01);
    const runway=airportPoint(plane.stop,0,78);
    assert(Math.hypot(plane.x-runway.x,plane.z-runway.z)<.001);
    const gate=airportPoint(plane.stop,0,56);
    for(let k=0;k<4;k++){
      const station=point(k,0,9);
      assert(Math.hypot(gate.x-station.x,gate.z-station.z)>1000);
    }
  }
}
for(let s=0;s<period*4;s+=.1){
  const a=air(s,0),b=air(s,1);
  assert(Math.hypot(a.x-b.x,a.z-b.z)>600);
  assert(Math.abs(Math.hypot(service(s,0).x,service(s,0).z)-radius)<.001);
}
for(const h of houses){
  const {x,z}=h.doorPos;
  assert.equal(nearbyHome(x,z)?.id,h.id);
  assert(Math.hypot(x,z)<WORLD_CONFIG.playableHalf);
  assert(!visiting(x,z,23));
  assert(visiting(x,z,20));
  assert.equal(visiting(x,z,12),family(x,z).elder);
}
assert.equal(FAST_TRAVEL_POINTS.filter(p=>p.id.startsWith('rail_')).length,4);
console.log('Rail continuity, air separation, household access and regional map anchors passed');

import {selectWalls,obscured} from './src/world/occlusion';
for(let i=0;i<4;i++){
  const eye={...point(i,3,12),y:3};
  selectWalls(eye);
  const box=(x:number,y:number)=>{
    const p=point(i,x,-450);
    return new THREE.Box3(new THREE.Vector3(p.x-1,0,p.z-1),new THREE.Vector3(p.x+1,y,p.z+1));
  };
  assert(obscured(eye,box(3,10)));
  assert(!obscured(eye,box(3,50)));
  assert(!obscured(eye,box(104,10)));
}
console.log('Regional house occlusion, skyline and gaps passed');

for(const i of [1,3]){
  const eye={...airportPoint(i,0,61),y:3};
  selectWalls(eye);
  const target=(x:number,y:number)=>{
    const q=airportPoint(i,x,-40);
    return new THREE.Box3(new THREE.Vector3(q.x-.3,0,q.z-.3),new THREE.Vector3(q.x+.3,y,q.z+.3));
  };
  assert(obscured(eye,target(36,3)));
  assert(!obscured(eye,target(0,3)));
  assert(!obscured(eye,target(36,60)));
  assert(!obscured(eye,target(330,3)));
}
console.log('Airport walls preserve both gate openings, roof and exterior sightlines');
