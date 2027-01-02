import assert from 'node:assert/strict';
import {playVoiceLine,setVoiceOverEnabled,stopVoiceLine} from './src/systems/voiceHook';

// Contract test only. No real or cloned voice samples are embedded.
const voices=[{lang:'hi-IN',name:'Test Male'},{lang:'hi-IN',name:'Test Female'}];
const calls:SpeechSynthesisUtterance[]=[];
let stops=0;
class Line {constructor(public text:string){}}
Object.assign(globalThis,{SpeechSynthesisUtterance:Line,window:{speechSynthesis:{
  getVoices:()=>voices,cancel:()=>{stops++},speak:(line:SpeechSynthesisUtterance)=>calls.push(line)
}}});
const request={speaker:'Test',voiceLineId:'qa',text:'चाय तैयार है।',volume:.36};
playVoiceLine({...request,gender:'female'});
playVoiceLine({...request,gender:'male'});
assert.equal(calls[0].voice,voices[1]);
assert.equal(calls[1].voice,voices[0]);
assert.equal(calls[0].volume,.36);
assert.equal(calls[0].text,request.text);
const previous=stops;
stopVoiceLine();
assert.equal(stops,previous+1);
setVoiceOverEnabled(false);
playVoiceLine(request);
assert.equal(calls.length,2);
console.log('Voice routing, level, stop and disable passed with mock browser voices');
