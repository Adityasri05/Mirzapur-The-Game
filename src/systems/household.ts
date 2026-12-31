import {useGameStore} from '../store/useGameStore';
import {create} from 'zustand';

export const household=create(()=>({meal:false,showerUntil:0,round:0,score:0,studied:false}));
export const stations=[
  ['cook','Cook dal and rice',1.87,-3.16],
  ['eat','Eat at the table',1.88,2.94],
  ['sleep','Sleep • 8 hours',-2.04,-3.1],
  ['bath','Take a shower',4.78,-3.46],
  ['study','Study • 1 hour',-2.99,1.65],
  ['play','Play PC • reflex test',-4.81,1.68],
] as const;

export function homeTarget(x:number,z:number){
  const state=household.getState();
  for(const [id,title,sx,sz] of stations){
    const distance=Math.hypot(x-sx,z-sz);
    if(distance>1.16 || (id==='bath' && x<3.75))continue;
    const label=id==='play'&&state.round?'Press E when the screen turns green':
      id==='cook'&&state.meal?'Dinner ready • go to table':title;
    return {type:'activity' as const,id:'home:'+id,label,keyHint:'E' as const,distance};
  }
}

export function useStation(id:string,x:number,z:number){
  const s=useGameStore.getState();
  if(s.activeInteriorId!=='player_home'||homeTarget(x,z)?.id!==id)return;
  const h=household.getState(), now=performance.now();
  const heal=(amount:number)=>useGameStore.setState({health:Math.min(s.maxHealth,s.health+amount)});
  let msg='';
  switch(id){
    case 'home:cook':
      if(!h.meal){household.setState({meal:true});s.advanceGameClock(.5)}
      msg='Dal and rice served at the dining table';break;
    case 'home:eat':
      if(!h.meal){msg='Prepare dinner at the stove first';break}
      household.setState({meal:false});heal(25);msg='Dinner finished • health restored';break;
    case 'home:sleep':
      s.advanceGameClock(8);heal(s.maxHealth);msg='Eight hours of rest • full health';break;
    case 'home:bath':
      if(now<h.showerUntil)return;
      household.setState({showerUntil:now+4500});s.advanceGameClock(.25);msg='Freshened up • 15 minutes';break;
    case 'home:study':
      household.setState({studied:true});s.advanceGameClock(1);msg='Studied for one hour • wider PC timing window';break;
    case 'home:play': {
      if(!h.round||now-h.round>4000){
        household.setState({round:now+1200+Math.random()*1800});
        msg='Press E again as soon as the monitor turns green';break;
      }
      const elapsed=now-h.round;
      const win=elapsed>=0&&elapsed<(h.studied?900:600);
      const score=h.score+Number(win);
      household.setState({round:0,score});
      msg=(elapsed<0?'Too early':win?'Hit! '+Math.round(elapsed)+' ms':'Too slow')+' • Score '+score;break;
    }
  }
  s.pushToast(msg,'gold');
}
