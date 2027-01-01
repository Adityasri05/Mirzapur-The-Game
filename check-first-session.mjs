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
const timer=setTimeout(()=>proc.kill(),300000);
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
 await send('Page.navigate',{url:process.env.QA_LIVE?'https://mirzapur-the-game.vercel.app/':'http://127.0.0.1:'+server.address().port+'/'});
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
 if(process.env.NO_GL){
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
}finally{clearTimeout(timer);proc.kill();process.exitCode=passed&&!failed?0:1}
