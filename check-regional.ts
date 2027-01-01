import {immersionAt} from './src/world/roadNetwork';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {airports,stations,districtOffset,boardingWait,accessRoads,onTransportGround,airportPoint,air,commuter,houses,point,service,period,dwell,visiting,radius,family} from './src/world/transit';
import {nearbyHome} from './src/world/homeDoors';
import {WORLD_CONFIG} from './src/world/worldConfig';
import {FAST_TRAVEL_POINTS} from './src/data/fastTravel';
const bridgeX=-Math.sqrt(radius**2-556**2);
assert.equal(immersionAt(bridgeX,-556),0);
assert.equal(immersionAt(bridgeX+20,-556),1);
for(let n=0;n<8;n++){
  const start=n*period;
  for(const airport of [true,false]){
    const from=airport?1:n%2*2,to=airport?1:2-from;
    const board=commuter(start+8,airport,from,1),exit=commuter(start+period+2,airport,to,1);
    assert(board.visible&&exit.visible&&board.boarding&&!exit.boarding);
    assert.equal(board.vehicle,exit.vehicle);
  }
  for(let i=0;i<1;i++){
    const v=service(start,i),next=service(start+period,i);
    assert.equal(v.stop,(n%2)*2);
    assert.equal(boardingWait(start,v.stop),0);
    assert.equal(boardingWait(start,next.stop),period);
    assert(Math.hypot(v.x-point(v.stop).x,v.z-point(v.stop).z)<.001);
    assert.equal(next.stop,2-v.stop);
    assert.equal(service(start+dwell,i).parked,false);
    assert.equal(service(start+dwell-.01,i).parked,true);
    const p=service(start+period-.01,i);
    assert(Math.hypot(next.x-p.x,next.z-p.z)<.01);
  }
  for(let id=0;id<1;id++){
    const plane=air(start,id),next=air(start+period,id);
    assert.equal(plane.stop,1);assert.equal(next.stop,1);
    assert.equal(plane.y,0);
    assert(Math.abs(plane.pitch)+Math.abs(plane.bank)<.0001);
    const touchdown=air(start+period-.01,id);
    assert(Math.hypot(touchdown.x-next.x,touchdown.z-next.z)<.01);
    const runway=airportPoint(plane.stop,0,78);
    assert(Math.hypot(plane.x-runway.x,plane.z-runway.z)<.001);
    const gate=airportPoint(plane.stop,0,56);
    for(const k of stations){
      const station=point(k,0,9);
      assert(Math.hypot(gate.x-station.x,gate.z-station.z)>1000);
    }
  }
}
for(let s=0;s<period*4;s+=.1){
  assert(service(s,0).x<.001);
  assert(Math.hypot(air(s,0).x,air(s,0).z)<1100);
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
assert.equal(FAST_TRAVEL_POINTS.filter(p=>p.id.startsWith('rail_')).length,2);
assert.equal(FAST_TRAVEL_POINTS.filter(p=>p.id.startsWith('airport_')).length,1);
for(const [x,z,ex,ez] of accessRoads)for(let n=0;n<=100;n++){
  const a=x+(ex-x)*n/100,b=z+(ez-z)*n/100;
  assert(onTransportGround(a,b));assert(!immersionAt(a,b));
  for(const h of houses){const q=point(h.i,h.x,h.z);assert(Math.hypot(q.x-a,q.z-b)>11)}
}
console.log('Rail continuity, air separation, household access and regional map anchors passed');

import {selectWalls,obscured} from './src/world/occlusion';
for(let i=0;i<4;i++){
  const center=houses.filter(h=>h.i===i)[4].x;
  const eye={...point(i,center,districtOffset(i)+12),y:3};
  selectWalls(eye);
  const box=(x:number,y:number)=>{
    const p=point(i,x+center-3,districtOffset(i)-450);
    return new THREE.Box3(new THREE.Vector3(p.x-1,0,p.z-1),new THREE.Vector3(p.x+1,y,p.z+1));
  };
  assert(obscured(eye,box(3,10)));
  assert(!obscured(eye,box(3,50)));
  assert(!obscured(eye,box(104,10)));
}
console.log('Regional house occlusion, skyline and gaps passed');

for(const i of airports){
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
