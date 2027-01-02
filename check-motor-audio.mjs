import {stripTypeScriptTypes} from 'node:module';
import fs from 'node:fs';

// Run the production synthesizer in a fresh, isolated Chrome audio graph.
// Export mono 16 kHz review samples alongside the other test evidence.
export async function checkMotorAudio(send,profile){
  const source=['motorSound','audio'].map(name=>stripTypeScriptTypes(
    fs.readFileSync('src/systems/'+name+'.ts','utf8').replace(/^import .*$/gm,'').replace(/^export /gm,''))).join('\n');
  const expression='(async()=>{'+source+`
  const output=[];
  for(const category of [...Object.keys(motors),'electric','mute']){
    const ctx=new OfflineAudioContext(1,16000,16000);
    const engine=new SoundEngine();
    engine.ctx=ctx;engine.ensureContext=()=>ctx;engine.masterGain=ctx.createGain();
    engine.vehicleBus=ctx.createGain();
    engine.vehicleBus.connect(engine.masterGain).connect(ctx.destination);
    engine.createNoiseBuffer();
    if(category==='mute')engine.setSettings(true,1);
    const kind=category==='mute'?'sedan':category==='electric'?'auto':category;
    engine.updateEngine(true,7,true,kind,22,false,false,category==='electric');
    engine.playHorn(kind);
    const buf=await ctx.startRendering();
    const data=buf.getChannelData(0);
    let peak=0,energy=0,bytes='';
    for(const v of data){
      peak=Math.max(peak,Math.abs(v));energy+=v*v;
      const n=Math.round(32767*v);
      bytes+=String.fromCharCode(n&255,(n>>8)&255);
    }
    output.push([category,peak,Math.sqrt(energy/data.length),btoa(bytes)]);
  }
  return output;
  })()`;
  const res=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(!res.result?.value)throw Error(res.exceptionDetails?.exception?.description??'Audio graph failed');
  const chunks=[];
  for(const [category,peak,rms,pcm] of res.result.value){
    if(!(category==='mute'?peak===0:peak<1&&rms>.002))throw Error('Invalid level '+category+' '+peak);
    console.log(category,'peak',peak.toFixed(3),'rms',rms.toFixed(3));
    chunks.push(Buffer.from(pcm,'base64'));
  }
  const raw=Buffer.concat(chunks),wav=Buffer.alloc(44);
  wav.write('RIFF');wav.writeUInt32LE(36+raw.length,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(raw.length,40);
  fs.writeFileSync(profile+'/motors.wav',Buffer.concat([wav,raw]));
}
