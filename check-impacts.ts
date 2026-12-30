import assert from 'node:assert/strict';
import { worldSpatialGrid } from './src/world/spatialHash';
import { liveWorld } from './src/systems/liveWorld';
import { createPlayerMotionTracker, evaluateAndApplyPlayerContacts, advancePlayerTimersAndVelocity } from './src/systems/characterPhysicsStep';

worldSpatialGrid.insert({id:'wall',label:'Wall',kind:'house',x:500,z:500,width:4,height:4,depth:4});
const tracker = createPlayerMotionTracker();
const hit = () => evaluateAndApplyPlayerContacts(tracker,502.36,500,-6,0,false);
assert.equal(evaluateAndApplyPlayerContacts(tracker,502.36,500,0,6,false)?.reaction === 'knockdown',false);
const event = hit();
assert.equal(event?.reaction,'knockdown');
assert(event && event.pushVx > 0);
assert(!hit());
const input = {moveDirX:0,moveDirZ:0,sprinting:false,blocking:false,dodging:false,dodgeDirX:0,dodgeDirZ:0,isGrounded:true,jumpRequested:false,inInterior:false};
let fell = false, recovering = false;
for (let i=0;i<180;i++) {
  advancePlayerTimersAndVelocity(tracker,1/60,0,0,0,input,false,false);
  fell ||= liveWorld.playerKnockdownTimer > 0;
  recovering ||= liveWorld.playerRecoverTimer > 0;
}
assert(fell && recovering);
assert.equal(liveWorld.playerRecoverTimer,0);
assert.equal(hit()?.reaction,'knockdown');
console.log('Wall glance, direct impact, cooldown and recovery passed');
