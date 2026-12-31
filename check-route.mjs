import {suite} from './chrome-suite.mjs';
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const proc=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--remote-debugging-pipe','--no-first-run','--mute-audio','--window-size=1280,720','--user-data-dir='+mkdtempSync(join(tmpdir(),'chowk-'))],{stdio:['ignore','ignore','ignore','pipe','pipe']});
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
 await send('Page.navigate',{url:'https://mirzapur-the-game.vercel.app/?dev=1'});
 await new Promise(r=>setTimeout(r,12000));
 if(process.env.PROFILE){await send('Profiler.enable');
 await send('Profiler.start');}
 console.log(await send('Runtime.evaluate',{expression:'console.log(location.href+" "+document.querySelector("script[src]")?.src);('+suite+')(true,'+JSON.stringify(process.env.BENCH==="play"?"play":process.env.BENCH?'perf':false)+')',awaitPromise:true}));
 if(process.env.PROFILE){const {profile}=await send('Profiler.stop');
 console.log(profile.nodes.sort((a,b)=>b.hitCount-a.hitCount).slice(0,22).map(n=>[n.callFrame.functionName,n.hitCount,n.callFrame.lineNumber,n.callFrame.columnNumber]));}
}finally{clearTimeout(timer);proc.kill();process.exitCode=passed&&!failed?0:1}
