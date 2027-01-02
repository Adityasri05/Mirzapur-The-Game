export async function suite(remote=false,regional=false,chowkOnly=false){
  const report=msg=>remote?console.log(msg):fetch('/report',{method:'POST',body:String(msg).slice(0,240)});
  addEventListener('error',e=>report('ERROR '+e.message));
  addEventListener('unhandledrejection',e=>report('ERROR '+e.reason));
  const button=label=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(label)&&!b.disabled);
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  const wait=async(fn,label)=>{
    for(let i=0;i<(label==='title'?500:160);i++){if(fn())return;await delay(180)}
    throw Error(label+' timed out: '+document.body.innerText.slice(0,140));
  };
  const press=async(code,duration=150)=>{
    for(const kind of ['keydown','keyup']){
      window.dispatchEvent(new KeyboardEvent(kind,{code,key:code.replace('Key',''),bubbles:true}));
      await delay(duration);
    }
  };
  const sample=async(walk=false,key='KeyW')=>{
    const gaps=[];
    await new Promise(requestAnimationFrame);
    const start=performance.now();
    const movement=walk?press(key,1200):null;
    let last=start;
    do{
      await new Promise(requestAnimationFrame);
      const now=performance.now();
      gaps.push(now-last);last=now;
    }while(last-start<4000);
    await movement;
    gaps.sort((a,b)=>a-b);
    const p95=gaps[Math.ceil(.95*gaps.length)-1];
    return [
      Math.round(1000*gaps.length/(last-start))+' fps',
      gaps.length+' frames',
      'P95 '+Math.round(p95)+' ms',
      'max '+Math.round(gaps.at(-1))+' ms',
      gaps.filter(ms=>ms>1000/30).length+' over 30 fps budget',
      gaps.filter(ms=>ms>=250).length+' stalls >=250 ms',
    ].join(', ');
  };
  const read=()=>document.body.innerText.replace(/\s+/g,' ');
  try{
    await wait(()=>button('New Game'),'title');
    await report('Title ready');
    if(!remote&&regional==='play'){
      const ctx=new OfflineAudioContext(2,1,48000);
      for(const track of ['ghat','neon','baraat','saawan']){
        const response=await fetch('/radio/'+track+'.wav');
        const clip=await ctx.decodeAudioData(await response.arrayBuffer());
        if(Math.abs(clip.duration-(['ghat','neon'].includes(track)?36:45))>.1||!clip.getChannelData(0).some(x=>Math.abs(x)>.01))throw Error('Invalid radio clip '+track);
        await report('Decoded '+track+' '+clip.duration+'s');
      }
    }
    await press('Enter');await delay(800);await press('Enter');await delay(1500);await press('F2');
    await wait(()=>button('Tea Stall Spawn'),'start');
    if(regional==='streets'){
      for(const place of ['Tea Stall Spawn','Mohalla Door','West Crossing','East Crossing','Ganga Ghat']){
        await wait(()=>button(place),place);button(place).click();await delay(3600);
        const stats=read().match(/Draws \/ Tris.{0,25}/)?.[0];
        await press('F2');await delay(600);
        await report(place+' '+await sample(true)+' '+stats);
        await press('F2');
      }
      await report('PASS');return;
    }
    if(regional==='perf'||regional==='play'||regional==='yard'){
      for(const place of regional==='yard'?['East Godown #4']:['Tea Stall Spawn','South Platform','East Airport','South Helipad','Mohalla Door']){
        button(place).click();await delay(3600);
        const stats=read().match(/Draws \/ Tris.{0,25}/)?.[0];
        if(regional==='play')await press('F2');
        await report(place+' '+await sample(true)+' '+stats);
        if(regional==='play')await press('F2');
      }
      await report('PASS');return;
    }
    if(regional){
      for(const place of ['South Helipad','East Airport','South Platform']){
        await wait(()=>button(place),place);
        button(place).click();await delay(2500);
        await press('KeyT');
        await wait(()=>/Space rise|Next (stop|departure)/.test(read()),'boarding '+place);
        await report(place+' '+read().match(/(Space rise|Next (stop|departure)).{0,50}/)?.[0]);
        if(place==='South Helipad'){
          await press('Space',1100);await press('ShiftLeft',2000);await press('KeyT');
          await wait(()=>read().includes('Arrived'),'landing');
        }
        await report(place+' '+await sample());
        if(place!=='South Helipad'){
          const expected=place==='East Airport'?'Mirzapur Airport':'North Campus';
          for(let n=0;n<1500&&!read().includes('Arrived • '+expected);n++)await delay(200);
          if(!read().includes('Arrived • '+expected))throw Error('Did not reach '+expected);
          await report('Arrived at '+expected);
        }
      }
      await report('PASS');return;
    }
    for(const place of ['Tea Stall Spawn','Ganga Ghat','Public School','Mohalla Door','Forest Trail']){
      button(place).click();await delay(3400);
      const walk=place==='Tea Stall Spawn'||place==='Ganga Ghat';
      if(place!=='Forest Trail')await report(place+(walk?' walk + stop ':' idle ')+await sample(walk));
      const metrics=read().match(/Draws \/ Tris.{0,65}/)?.[0];
      await report(place+' '+metrics);
      if(place==='Tea Stall Spawn'){
        await report(read().match(/GL: .{0,115}/)?.[0]??'Renderer unavailable');
        await report('Main Chowk settled '+await sample());
        if(chowkOnly){
          const counter=performance.getEntriesByType('resource').find(r=>r.name.endsWith('/chai_counter.glb'));
          await report('Counter bytes '+counter?.decodedBodySize);
          await report('Idle repeat '+await sample());
          await report('PASS');return;
        }
        await press('F2');await press('KeyM');
        await wait(()=>button('Jobs & Spots'),'world map');
        await delay(800);
        const map=document.querySelector('canvas.touch-none');
        if(!map)throw Error('Missing map canvas');
        const pixels=map.getContext('2d').getImageData(0,0,map.width,map.height).data;
        let home=0;
        for(let i=0;i<pixels.length;i+=4)if(pixels[i]===255&&pixels[i+1]===206&&pixels[i+2]===106)home++;
        if(home<8)throw Error('Missing gold home pin');
        await report('World map and home pin checked');
        await press('KeyM');await press('F2');
      }
      if(place==='Mohalla Door'){
        await report('Chowk House street walk '+await sample(true,'KeyD'));
        button(place).click();await delay(1500);
        await press('F2');await press('KeyE');
        await wait(()=>/Chowk House|Indigo House|Living room|Mohalla House/.test(read()),'house entry');
        await report('Entered house');await delay(750);
        await report('Interior '+await sample());
        await press('F2');
        await wait(()=>button('Home QA cook'),'home controls');
        for(const [id,result] of [['cook','Dal and rice served'],['eat','Dinner finished'],['bath','Freshened up'],['study','Studied for one hour'],['play','Press E again'],['sleep','Eight hours of rest']]){
          button('Home QA '+id).click();await delay(600);
          await press('KeyE');
          await wait(()=>read().includes(result),id);
          if(id==='play'){
            await press('KeyE');
            await wait(()=>read().includes('Score'),'PC result');
          }
          await report('Checked '+id);
        }
        button('Home QA exit').click();await delay(600);await press('F2');
        const exitStart=performance.now();
        await press('KeyE');await delay(1200);await press('F2');
        await wait(()=>button('Forest Trail')&&!read().includes('Exit Chowk House'),'house exit');
        await report('Return after sleep including 1.2s test delay: '+Math.round(performance.now()-exitStart)+' ms');
      }
    }
    await wait(()=>button('Respawn at Jan Seva Hospital'),'animal death');
    button('Respawn at Jan Seva Hospital').click();await delay(2000);
    await wait(()=>!button('Respawn at Jan Seva Hospital')&&read().includes('Jan Seva Hospital'),'respawn');
    await report('PASS');
  }catch(e){await report('FAIL '+e.message)}
}
