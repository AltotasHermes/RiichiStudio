import {State} from './model';
import {SoundCue} from './sound-effects';
type Player={play:(cue:SoundCue)=>unknown;stop:()=>void};
/** Route public table events, independently of rendering or tile selection. */
export class TableSounds {
 private lastDiscard='';
 constructor(private player:Player){}
 reset(){this.lastDiscard='';this.player.stop();}
 liveState(state:State,audible:boolean){
  if(state.stage==='qipai'){this.lastDiscard='';return;}
  const d=state.event?.dapai;if(state.stage!=='dapai'||!d)return;
  // Rivers retain called-away entries. Their total is a stable event sequence,
  // including identical tile codes discarded by the same player later on.
  const key=JSON.stringify([state.round,state.hand,state.honba,state.seats.reduce((n,s)=>n+s.river.length,0),d.l,d.p]);
  if(key===this.lastDiscard)return;this.lastDiscard=key;if(audible)this.player.play('discard');
 }
 replayEvent(event:any,audible:boolean){
  if(!audible)return;
  if(event?.dapai){this.player.play(event.dapai.p?.includes('*')?'lizhi':'discard');return;}
  if(event?.fulou){const meld=event.fulou.m as string;if(typeof meld!=='string'||!/^[mpsz][\d+=-]+$/.test(meld))return;const digits=meld.slice(1).match(/\d/g)??[];if(digits.length!==3&&digits.length!==4)return;const unique=new Set(digits.map(n=>n==='0'?'5':n));this.player.play(digits.length===4?'gang':unique.size===1?'peng':'chi');return;}
  if(event?.gang){this.player.play('gang');return;}
  if(event?.hule)this.player.play(event.hule.baojia==null?'zimo':'rong');
 }
}
