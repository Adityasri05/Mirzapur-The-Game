import {suite} from './chrome-suite.mjs';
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
  if(path==='/'){res.setHeader('Content-Type','text/html');res.end(html.replace('</body>','<img hidden src="/running"><script>('+suite.toString()+')(false,'+JSON.stringify(process.env.BENCH==="streets"?"streets":process.env.BENCH==="yard"?"yard":process.env.BENCH==="play"?"play":process.env.BENCH?"perf":Boolean(process.env.REGIONAL))+','+Boolean(process.env.CHOWK_ONLY)+')</script></body>'));return}
  const file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep)||!existsSync(file)){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');res.end(readFileSync(file));
});
server.listen(0,'127.0.0.1',()=>{
  const proc=spawn(chrome,['--headless','--no-first-run','--no-default-browser-check','--mute-audio','--user-data-dir='+profile,'--window-size=1280,720','--dump-dom','http://127.0.0.1:'+server.address().port+'/?dev=1'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  proc.stderr.on('data',d=>{if(/shader error|VALIDATE_STATUS|uncaught/i.test(d))console.error(String(d).slice(0,300))});
  const timer=setTimeout(()=>{console.log('Timed out');failed=true;finish();proc.kill()},process.env.REGIONAL?540000:240000);
  proc.on('exit',code=>{clearTimeout(timer);process.exitCode=code||failed||!done?1:0;server.close()});
});
