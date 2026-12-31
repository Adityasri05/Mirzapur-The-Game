import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,sep,join,extname} from 'node:path';

// Exercise the production assets in a clean, isolated Chrome profile.
// Port binding and the test harness are local to this process.
const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const root=resolve('dist');
const html=readFileSync(join(root,'index.html'),'utf8').replace(/<link[^>]*https:[^>]*>/g,'');
const profile=mkdtempSync(join(tmpdir(),'mirzapur-check-'));
let pending,done=false;
async function suite(){
  const report=msg=>fetch('/report',{method:'POST',body:String(msg).slice(0,240)});
  addEventListener('error',e=>report('ERROR '+e.message));
  addEventListener('unhandledrejection',e=>report('ERROR '+e.reason));
  const button=label=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(label)&&!b.disabled);
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  const wait=async(fn,label)=>{
    for(let i=0;i<160;i++){if(fn())return;await delay(180)}
    throw Error(label+' timed out: '+document.body.innerText.slice(0,140));
  };
  const press=async(code,duration=150)=>{
    for(const kind of ['keydown','keyup']){
      window.dispatchEvent(new KeyboardEvent(kind,{code,key:code.replace('Key',''),bubbles:true}));
      await delay(duration);
    }
  };
  const sample=async()=>{
    const gaps=[];
    const start=performance.now();
    let last=start;
    do{
      await new Promise(requestAnimationFrame);
      const now=performance.now();
      gaps.push(now-last);last=now;
    }while(last-start<2600);
    gaps.sort((a,b)=>a-b);
    return Math.round(1000*gaps.length/(last-start))+' fps, P95 '+Math.round(gaps[Math.floor(.95*gaps.length)])+' ms, max '+Math.round(gaps.at(-1))+' ms';
  };
  const read=()=>document.body.innerText.replace(/\s+/g,' ');
  try{
    await wait(()=>button('New Game'),'title');
    await report('Title ready');
    await press('Enter');await delay(800);await press('Enter');await delay(1500);await press('F2');
    await wait(()=>button('Tea Stall Spawn'),'start');
    for(const place of ['Tea Stall Spawn','Ganga Ghat','Public School','Mohalla Door','Forest Trail']){
      button(place).click();await delay(3400);
      if(place==='Tea Stall Spawn'||place==='Ganga Ghat')await press('KeyW',1200);
      const metrics=read().match(/FPS \/ Frame.{0,110}/)?.[0];
      await report(place+' '+metrics+' | '+(place==='Forest Trail'?'':await sample()));
      if(place==='Mohalla Door'){
        await press('F2');await press('KeyE');
        await wait(()=>/Indigo House|Living room|Mohalla House/.test(read()),'house entry');
        await report('Entered house');await delay(750);await press('KeyE');await delay(1200);await press('F2');
        await wait(()=>button('Forest Trail')&&!read().includes('Exit Mohalla House'),'house exit');
      }
    }
    await wait(()=>button('Respawn at Jan Seva Hospital'),'animal death');
    button('Respawn at Jan Seva Hospital').click();await delay(2000);
    await wait(()=>!button('Respawn at Jan Seva Hospital')&&read().includes('Jan Seva Hospital'),'respawn');
    await report('PASS');
  }catch(e){await report('FAIL '+e.message)}
}
const mime={'.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.glb':'model/gltf-binary','.html':'text/html','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
let failed=false;
function finish(){done=true;pending?.end();server.close();}
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/report'&&req.method==='POST'){
    let msg='';req.on('data',chunk=>{if(msg.length<300)msg+=chunk});
    req.on('end',()=>{console.log(msg);res.end();if(/^(ERROR|FAIL)/.test(msg))failed=true;if(/^(PASS|FAIL)/.test(msg))finish()});return;
  }
  if(path==='/running'){pending=res;return}
  if(path==='/'){res.setHeader('Content-Type','text/html');res.end(html.replace('</body>','<img hidden src="/running"><script>('+suite.toString()+')()</script></body>'));return}
  const file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)||!existsSync(file)){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');res.end(readFileSync(file));
});
server.listen(0,'127.0.0.1',()=>{
  const proc=spawn(chrome,['--headless','--no-first-run','--no-default-browser-check','--mute-audio','--user-data-dir='+profile,'--window-size=1280,720','--dump-dom','http://127.0.0.1:'+server.address().port+'/?dev=1'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  proc.stderr.on('data',d=>{if(/shader error|VALIDATE_STATUS|uncaught/i.test(d))console.error(String(d).slice(0,300))});
  const timer=setTimeout(()=>{console.log('Timed out');failed=true;finish();proc.kill()},150000);
  proc.on('exit',code=>{clearTimeout(timer);process.exitCode=code||failed||!done?1:0;server.close()});
});
