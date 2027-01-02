import type {VehicleCategory} from '../types/game';

// Original Web Audio motor and diaphragm horn designs. Frequencies in Hz.
export const motors:Record<VehicleCategory,{idle:number;rise:number;cut:number;wave:OscillatorType;horn:number[];duration:number;road:number}>={
 motorcycle:{idle:39,rise:166,cut:310,wave:'sawtooth',horn:[438],duration:.16,road:.018},
 scooter:{idle:67,rise:128,cut:410,wave:'triangle',horn:[529],duration:.13,road:.014},
 auto:{idle:53,rise:102,cut:350,wave:'square',horn:[366,451],duration:.19,road:.026},
 sedan:{idle:48,rise:115,cut:215,wave:'triangle',horn:[405,503],duration:.21,road:.032},
 suv:{idle:38,rise:96,cut:205,wave:'sawtooth',horn:[348,426],duration:.25,road:.039},
 jeep:{idle:32,rise:85,cut:275,wave:'square',horn:[321,388],duration:.23,road:.043},
 pickup:{idle:28,rise:80,cut:184,wave:'sawtooth',horn:[278,340],duration:.27,road:.046},
 truck:{idle:24,rise:63,cut:154,wave:'sawtooth',horn:[160,204],duration:.36,road:.058},
};

export function horn(ctx:BaseAudioContext,out:AudioNode,category:VehicleCategory,level:number,pan:number){
 const spec=motors[category],t=ctx.currentTime,end=t+spec.duration;
 const panner=ctx.createStereoPanner();
 panner.pan.value=Math.max(-1,Math.min(1,pan));panner.connect(out);
 const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=spec.horn[0]*4;filter.connect(panner);
 const envelope=ctx.createGain();envelope.connect(filter);
 const peak=.105*level/Math.sqrt(spec.horn.length);
 envelope.gain.setValueAtTime(0,t);
 envelope.gain.linearRampToValueAtTime(peak,t+.012);
 envelope.gain.setValueAtTime(peak*.84,end-.04);
 envelope.gain.linearRampToValueAtTime(0,end);
 for(const frequency of spec.horn){
   // Uneven harmonics of a vibrating disc and a brief detuned attack.
   const osc=ctx.createOscillator();
   const partials=frequency<300?[0,1,.85,.69,.48,.26,.32,.14,.12]:[0,1,.62,.32,.48,.15,.11,.06];
   osc.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length),Float32Array.from(partials)));
   const buzz=ctx.createOscillator(),depth=ctx.createGain();
   buzz.frequency.value=frequency/14;
   depth.gain.setValueAtTime(frequency*.027,t);
   depth.gain.exponentialRampToValueAtTime(frequency*.004,t+.045);
   buzz.connect(depth).connect(osc.frequency);
   buzz.start(t);buzz.stop(end+.01);
   osc.frequency.setValueAtTime(frequency*.94,t);
   osc.frequency.linearRampToValueAtTime(frequency,t+.018);
   osc.frequency.setValueAtTime(frequency,end-.04);
   osc.frequency.linearRampToValueAtTime(frequency*.96,end);
   osc.connect(envelope);osc.start(t);osc.stop(end+.01);
 }
}

// The period represents two crank revolutions. Short unequal combustion
// bursts excite a damped exhaust resonance, with cylinder-specific timing.
// All samples are generated here. No external recordings or music.
const firing:Record<VehicleCategory,number[]>={
 motorcycle:[0],scooter:[0],auto:[0,.47],sedan:[0,.25,.5,.75],
 jeep:[0,.248,.507,.748],pickup:[0,.33,.67],suv:[0,.166,.33,.5,.67,.83],truck:[0,.168,.331,.504,.66,.84],
};
export function motorCycle(ctx:BaseAudioContext,category:VehicleCategory){
  const times=firing[category],spec=motors[category];
  const data=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
  const samples=data.getChannelData(0);
  const cycles=Math.max(5,Math.round(spec.idle/times.length));
  let seed=spec.cut;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
  for(let i=0;i<cycles;i++)for(const offset of times){
    const start=Math.round((i+offset)*ctx.sampleRate/cycles+rand()*ctx.sampleRate*.002);
    const amplitude=.78+rand()*.35;
    const pitch=65+spec.idle*1.1+rand()*13;
    let filtered=0;
    for(let j=0;j<ctx.sampleRate*.044;j++){
      const t=j/ctx.sampleRate;
      filtered=.74*filtered+.26*rand();
      const resonance=Math.sin(6.283*t*(pitch+58*Math.exp(-t*155)));
      samples[(start+j+samples.length)%samples.length]+=amplitude*(resonance*.55+filtered*2.3)*Math.exp(-t*94)*Math.min(1,t*1700);
    }
  }
  return data;
}
