import fs from 'node:fs';import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const profile=mkdtempSync(join(tmpdir(),'chowk-'));
console.log('Test profile and screenshots',profile);
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless',...(process.env.NO_GL?['--disable-webgl']:[]),'--remote-debugging-pipe','--no-first-run','--mute-audio','--window-size=1280,720','--user-data-dir='+profile],{stdio:['ignore','ignore','ignore','pipe','pipe']});
let passed=false,failed=false;
let n=0,buf='',sid;
const pending=new Map();
proc.stdio[4].setEncoding('utf8').on('data',s=>{
  const msgs=(buf+s).split('\0');buf=msgs.pop();
  for(const str of msgs){
    const msg=JSON.parse(str);
    if(msg.method==='Runtime.exceptionThrown'){failed=true;console.error(msg.params.exceptionDetails.exception?.description)}
    if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error')console.error(msg.params.entry.url,msg.params.entry.text);
    if(msg.id){pending.get(msg.id)?.(msg.result??msg.error);pending.delete(msg.id)}
    if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='log'){
      const line=msg.params.args[0]?.value;
      if(line==='PASS')passed=true;
      if(/^(ERROR|FAIL)/.test(line))failed=true;
      console.log(line);
    }
  }
});
function send(method,params={}){
  return new Promise(resolve=>{
    pending.set(++n,resolve);
    proc.stdio[3].write(JSON.stringify({method,params,id:n,sessionId:sid})+'\0');
  });
}
const timer=setTimeout(()=>proc.kill(),process.env.FLEET_QA?540000:300000);
try{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'});
 sid=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
 await send('Runtime.enable');
 await send('Log.enable');

 const server=createServer((req,res)=>{
   const path=new URL(req.url,'http://localhost').pathname;
   if(path.includes('..')||path.includes('\\'))return res.end();
   const file='dist'+(path==='/'?'/index.html':path);
   if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
   res.setHeader('Content-Type',file.endsWith('.svg')?'image/svg+xml':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');
   if(path==='/')return res.end(fs.readFileSync(file,'utf8').replace(/<link[^>]*https:[^>]*>/g,''));
   fs.createReadStream(file).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));server.unref();
 await send('Page.navigate',{url:process.env.QA_LIVE?'https://mirzapur-the-game.vercel.app/':'http://127.0.0.1:'+server.address().port+(process.env.RIVER_QA?'/?dev=1':process.env.FLEET_QA?'/?dev=1&fleetRun':process.env.CAST_PAIR?'/?dev=1&castPair':process.env.CAST_QA?'/?dev=1':'/')});
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 async function read(){return (await send('Runtime.evaluate',{expression:'document.body.innerText',returnByValue:true})).result?.value||''}
 async function shot(name){
   console.log(name,(await read()).slice(0,235));
   const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:80});
   fs.writeFileSync(join(profile,name+'.jpg'),Buffer.from(data,'base64'));
 }
 async function key(code,key=code){
   for(const type of ['keyDown','keyUp']){await send('Input.dispatchKeyEvent',{type,code,key,windowsVirtualKeyCode:({Enter:13,Escape:27,Tab:9})[code]??0});await sleep(220)}
 }
 async function waitFor(re){for(let i=0;i<140;i++){if(re.test(await read()))return;await sleep(450)}await shot('timeout');throw Error('Missing '+re)}
 const evaluate=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true})).result?.value;
 console.log((await send('Browser.getVersion')).product);
 if(process.env.MOTOR_QA && !process.env.QA_LIVE){
   await waitFor(/New Game/i);
   const {checkMotorAudio}=await import('./check-motor-audio.mjs');
   await checkMotorAudio(send,profile);passed=true;
 }else if(process.env.NO_GL){
   await send('Emulation.setDeviceMetricsOverride',{width:683,height:384,deviceScaleFactor:1,mobile:false});
   await sleep(1500);console.log('Fallback', (await read()).slice(0,160));
   await waitFor(/Retry WebGL Check/i);
   console.log('Timing',await evaluate("JSON.stringify({ms:performance.now(),paint:performance.getEntriesByType('paint').map(e=>[e.name,e.startTime]),resources:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0)})"));
   await shot('unavailable');
   await evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Settings'); b.focus(); b.click()})()");
   await sleep(450);
   await key('Tab');
   console.log('Modal',await evaluate("JSON.stringify([document.activeElement.outerHTML.slice(0,130),document.querySelectorAll('[role=dialog] [aria-pressed]').length,document.querySelector('input[type=range]')?.ariaLabel])"));
   if(!await evaluate("document.activeElement.closest('[role=dialog]') && document.querySelectorAll('[role=dialog] [aria-pressed]').length===9 && [...document.querySelectorAll('input[type=range]')].every(i=>i.ariaLabel)"))throw Error('Missing settings focus or control labels');
   await shot('settings');
   await key('Escape');
   console.log('Returned focus',await evaluate("document.activeElement.tagName+' '+document.activeElement.innerText.slice(0,18)"));
   passed=!!(await evaluate("document.activeElement.innerText.trim()==='Settings' && document.activeElement.tagName==='BUTTON'"));
 }else{
 await waitFor(/new game/i);
 console.log('bundle',await evaluate('document.scripts[0].src'));console.log('GPU',await evaluate("(()=>{let gl=document.querySelector('canvas')?.getContext('webgl2');return gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})()"));await shot('title');
 await key('Enter');await waitFor(/A Ledger at the Crossroads/i);await shot('brief');
 await key('Enter');await waitFor(/WASD Move/i);await sleep(2000);await shot('spawn');
 console.log('At spawn capture including QA input delays',await evaluate("JSON.stringify({ms:performance.now(),heap:performance.memory?.usedJSHeapSize,resources:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0),paint:performance.getEntriesByType('paint').map(e=>[e.name,e.startTime])})"));
 if(process.env.RIVER_QA && !process.env.QA_LIVE){
   console.log('Hindi voices',await evaluate("speechSynthesis.getVoices().filter(v=>v.lang.startsWith('hi')).length"));
   await key('KeyX','x');
   for(const label of ['West Crossing','East Crossing','Ganga Ghat']){
     await key('F2');
     await waitFor(/Tea Stall Spawn/i);
     const ok=await evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith("+JSON.stringify(label)+"));if(!b)return false;b.click();return true})()");
     if(!ok)throw Error('No QA location '+label);
     await sleep(1500);await key('F2');await sleep(2600);
     await shot(label);
     await send('Input.dispatchKeyEvent',{type:'keyDown',code:'ShiftLeft',key:'Shift'});
     await send('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyW',key:'w'});
     await sleep(label==='Ganga Ghat'?23000:9000);
     await send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyW',key:'w'});
     await send('Input.dispatchKeyEvent',{type:'keyUp',code:'ShiftLeft',key:'Shift'});
     await shot(label+'-walk');
   }
   passed=true;
 }else if(process.env.FLEET_QA && !process.env.QA_LIVE){
   const hold=async(code,key,ms)=>{
     await send('Input.dispatchKeyEvent',{type:'keyDown',code,key});await sleep(ms);
     await send('Input.dispatchKeyEvent',{type:'keyUp',code,key});await sleep(300);
   };
   const speed=async()=>Number(await evaluate("[...document.querySelectorAll('span')].find(s=>s.textContent==='KM/H')?.previousElementSibling?.textContent"));
   const failures=[];
   for(const category of ['bike','scooter','auto','sedan','suv','jeep','pickup','truck']){
     await key('F2');await sleep(450);
     const selected=await evaluate("(()=>{const b=[...document.querySelectorAll('button[title]')].find(b=>b.title.startsWith('Mount & test IK')&&b.textContent.trim()==="+JSON.stringify(category)+");if(!b)return false;b.click();return true})()");
     if(!selected)throw Error('Dev fleet button missing '+category);
     await sleep(900);await key('F2');await sleep(1300);await shot('parked-'+category);await key('KeyF','f');await waitFor(/KM\/H/i);
     await key('KeyH','h');await hold('KeyW','w',950);
     const kmh=await speed();await shot('drive-'+category);
     await hold('Space',' ',1350);
     if(await speed()>2)await hold('Space',' ',1800);
     await key('KeyF','f');await waitFor(/FISTS/i);
     console.log('Fleet',category,kmh,'km/h before braking, exited');
     if(!(kmh>0))failures.push(category);
     await waitFor(/(?:Ride|Drive|Enter) [A-Za-z]/i);
     await key('KeyF','f');await waitFor(/KM\/H/i);
     console.log('F re-entry',category);
     await key('KeyF','f');await waitFor(/FISTS/i);
   }
   if(failures.length)throw Error('Speed not verified for '+failures.join(', '));
   passed=true;
 }else if(process.env.CAST_PAIR && !process.env.QA_LIVE){
   await key('KeyV','v');await sleep(1200);await shot('pair-a');await sleep(850);await shot('pair-b');
   passed=true;
 }else if(process.env.CAST_QA && !process.env.QA_LIVE){
 await key('KeyV','v');await sleep(1400);await shot('first');
 // Look across the counter from the sidewalk using a real mouse drag.
 const drag=async(x,y)=>{
   for(const [type,px,py] of [['mousePressed',620,336],['mouseMoved',620+x,336+y],['mouseReleased',620+x,336+y]]){
     await send('Input.dispatchMouseEvent',{type,x:px,y:py,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
     await sleep(160);
   }
 };
 await drag(-174,-114);await sleep(1000);await shot('counter');
 await drag(174,114);
 await key('KeyV','v');await sleep(800);
 for(const label of ['dusk','night','day']){
   await key('Escape');
   await evaluate("[...document.querySelectorAll('button')].find(b=>b.innerText.trim().startsWith('Light'))?.click()");
   await key('Escape');await sleep(1700);await shot(label);
 }
 await key('F2');
 async function click(label){
   const ok=await evaluate("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==="+JSON.stringify(label)+")?.click()??null");
   const found=await evaluate("[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==="+JSON.stringify(label)+")");
   if(!found&&label!=='Open Studio')throw Error(label);
   await sleep(1800);
 }
 await click('Motorcycle Bay');await key('F2');await sleep(600);
 await key('KeyF','f');await waitFor(/KM\/H/i);await shot('ride');
 await key('KeyH','h');await key('KeyG','g');await waitFor(/Engine stopped/i);await key('KeyG','g');await waitFor(/Engine started/i);
 await key('KeyV','v');await sleep(800);await shot('ride-first');
 await key('KeyV','v');await key('KeyF','f');await waitFor(/FISTS/i);await shot('on-foot');
 await key('F2');await sleep(800);
 await click('Open Studio');await waitFor(/Face CU/i);
 await evaluate("(()=>{const s=document.createElement('style');s.textContent='main>*:not(:has(canvas)){visibility:hidden!important}';document.head.appendChild(s)})()");
 await click('Face CU');
 for(const m of ['Guddu','Renu','Golu','Verma','Masterji']){await click(m);await shot(m)}
 await click('Guddu');
 for(const mode of ['Full Body','Walk','Running','Seated','Speaking','Jump/Fall','Stand up','Mount pose','Dismount pose','Driver IK']){await click(mode);await shot(mode.replace('/','-'))}
 for(const v of ['motorcycle','scooter','auto','sedan','suv','jeep','pickup','truck']){await click('IK '+v);await shot(v)}

 passed=true;
 }else{
 await send('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyW',key:'w'});try {
   for(let i=0;i<45;i++){
     if(/Talk to Pappu Chaiwala/i.test(await read()))break;
     await sleep(100);
   }
 } finally {
 await send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyW',key:'w'}); }
 await waitFor(/Talk to Pappu Chaiwala/i);await sleep(600);await shot('approach');
 await key('KeyE','e');await sleep(800);await shot('talk');
 await waitFor(/tea stall owner/i);await key('Digit2','2');await sleep(800);await shot('reward');
 await waitFor(/Take the ledger/i);await key('Escape');await sleep(600);await key('KeyE','e');await sleep(800);await shot('repeat');await waitFor(/Take the ledger/i);
 await key('Escape');
 await key('KeyM','m');await sleep(1000);await shot('map');await waitFor(/Purvanchal atlas/i);
 const xy=await evaluate("(()=>{const c=document.querySelector('canvas.touch-none');if(!c)return null;const b=c.getBoundingClientRect();return [b.left+b.width*.69,b.top+b.height*.61]})()");
 if(!xy)throw Error('Missing local map canvas');
 for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x:xy[0],y:xy[1],button:'right',buttons:type==='mousePressed'?2:0,clickCount:1});
 await waitFor(/clear pin/i);await sleep(500);await shot('route');
 await evaluate("[...document.querySelectorAll('button')].find(b=>/clear pin/i.test(b.innerText))?.click()");
 await key('Escape');await key('Escape');await sleep(500);await shot('pause');
 await send('Runtime.evaluate',{expression:"[...document.querySelectorAll('button')].find(b=>/save game/i.test(b.innerText))?.click()"});
 await waitFor(/Saved on this device/i);
 await evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(b=>/Restart Mission/i.test(b.innerText));window.confirm=()=>false;b.click()})()");
 await waitFor(/PAUSED/);
 await evaluate("(()=>{window.confirm=()=>true;[...document.querySelectorAll('button')].find(b=>/Restart Mission/i.test(b.innerText)).click()})()");
 await waitFor(/A Ledger at the Crossroads/i);
 await send('Page.reload');await waitFor(/continue/i);await shot('saved');
 await waitFor(/new game/i);await key('Enter');
 await sleep(7000);await shot('restored');await waitFor(/MAIN CHOWK/i);await waitFor(/1,?700/);if(!/^100$/m.test(await read()))throw Error('Health changed on approach');
 passed=true;console.log('PASS');
}
}
}finally{clearTimeout(timer);proc.kill();process.exitCode=passed&&!failed?0:1}
