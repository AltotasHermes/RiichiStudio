import M from '@kobalab/majiang-core';
import {tilesOf,replayState} from './model';
import type {Choice,Replay,State} from './model';
export interface PracticeTask {decisionId:number;eventIndex:number;kind:'discard'|'call';state:State;choices:Choice[];length:'east'|'south';}
export interface PracticeAttempt {task:PracticeTask;selected:string|null;riichi:boolean;answer:Choice|null;}
const copy=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const validTile=(p:any)=>typeof p==='string'&&/^(?:[mps][0-9]|z[1-7])$/.test(p);
const choices=new Set(['discard','riichi','chi','pon','kan','ron','tsumo','pass','abort']);
/** Deliberately project the decision into a question without either answer or
 * advice. Whitelist public fields; opponent concealed faces and extra metadata
 * never become part of an exercise, even if an imported snapshot contains them. */
export function practiceTask(r:Replay,decisionId:number):PracticeTask{
 const matches=r.decisions?.filter(d=>d?.id===decisionId);if(matches?.length!==1)throw Error('This decision cannot be used for practice.');
 const d=matches[0];if(d.automatic===true||!Number.isInteger(d.eventIndex)||d.eventIndex<0||d.eventIndex>=r.events.length)throw Error('This decision cannot be used for practice.');const s=replayState(r,d.eventIndex,false),boundary=r.events[d.eventIndex],e=boundary?.kaigang?r.events[d.eventIndex-1]:boundary;
 if(!Number.isInteger(d.id)||!Number.isInteger(d.eventIndex)||!['discard','call'].includes(d.kind)||!s||!Array.isArray(s.seats)||s.seats.length!==4||!Number.isInteger(s.ownWind)||!Number.isInteger(d.seat)||s.ownWind!==d.seat||s.ownWind<0||s.ownWind>3)throw Error('This decision cannot be used for practice.');
 const hand=M.Shoupai.fromString(d.hand),owned=tilesOf(hand),own=s.seats.find((p:any)=>p.id===0);
 if(!own||own.wind!==s.ownWind||JSON.stringify(own.tiles)!==JSON.stringify(owned)||!Array.isArray(d.legalChoices)||!d.legalChoices.length||d.legalChoices.length>40)throw Error('This decision cannot be used for practice.');
 let event:any;
 if(d.kind==='discard'){
  const z=e?.zimo??e?.gangzimo,f=e?.fulou;
  if(z?.l===s.ownWind&&validTile(z.p))event={[e.gangzimo?'gangzimo':'zimo']:{l:z.l,p:z.p}};
  else if(f?.l===s.ownWind&&typeof f.m==='string')event={fulou:{l:f.l,m:f.m}};
 }else{
  if(e?.dapai&&e.dapai.l!==s.ownWind&&validTile(e.dapai.p?.slice(0,2)))event={dapai:{l:e.dapai.l,p:e.dapai.p}};
  else if(e?.gang&&e.gang.l!==s.ownWind&&typeof e.gang.m==='string')event={gang:{l:e.gang.l,m:e.gang.m}};
 }
 if(!event)throw Error('This decision cannot be used for practice.');
 const ids=new Set<string>();const legal:Choice[]=d.legalChoices.map((c:any)=>{
  if(!c||typeof c.id!=='string'||c.id.length>80||ids.has(c.id)||!choices.has(c.kind)||typeof c.label!=='string'||c.label.length>80||!c.reply||typeof c.reply!=='object'||Array.isArray(c.reply))throw Error('This decision cannot be used for practice.');ids.add(c.id);
  if(Object.keys(c.reply).length!==(c.kind==='pass'?0:1))throw Error('This decision cannot be used for practice.');
  if(Object.entries(c.reply).some(([k,v])=>!['dapai','hule','fulou','gang','daopai'].includes(k)||typeof v!=='string'||v.length>40))throw Error('This decision cannot be used for practice.');
  if(c.kind==='discard'||c.kind==='riichi'){
   if(d.kind!=='discard'||typeof c.tile!=='string'||!validTile(c.tile.slice(0,2))||!/^.{2}_?$/.test(c.tile)||c.reply.dapai!==c.tile+(c.kind==='riichi'?'*':'')||!owned.some(p=>p.code===c.tile.slice(0,2)&&(!c.tile.includes('_')||!!p.drawn)))throw Error('This decision cannot be used for practice.');
  }else if(c.kind==='pass'){if(d.kind!=='call'||Object.keys(c.reply).length)throw Error('This decision cannot be used for practice.');}
  else if(c.kind==='ron'||c.kind==='tsumo'){if(c.reply.hule!=='-'||(c.kind==='ron')!==(d.kind==='call'))throw Error('This decision cannot be used for practice.');}
  else if(c.kind==='abort'){if(d.kind!=='discard'||c.reply.daopai!=='-')throw Error('This decision cannot be used for practice.');}
  else if(!c.meld||!M.Shoupai.valid_mianzi(c.meld)||(c.reply.fulou??c.reply.gang)!==c.meld||(c.kind==='chi'||c.kind==='pon')&&(d.kind!=='call'||!c.reply.fulou)||c.kind==='kan'&&(d.kind==='call'?!c.reply.fulou:!c.reply.gang))throw Error('This decision cannot be used for practice.');
  return {id:c.id,kind:c.kind,label:c.label,reply:copy(c.reply),...(c.tile?{tile:c.tile}:{}),...(c.meld?{meld:c.meld}:{})};
 });
 const number=(x:any,min=0,max=1000000)=>{if(!Number.isInteger(x)||x<min||x>max)throw Error('This decision cannot be used for practice.');return x;};
 const idsSeen=new Set<number>(),winds=new Set<number>();
 const state:State={round:number(s.round,0,3),hand:number(s.hand,0,3),honba:number(s.honba),sticks:number(s.sticks),remaining:number(s.remaining,0,70),ownWind:s.ownWind,active:number(s.active,0,3),event,stage:Object.keys(event)[0],indicators:s.indicators?.map((p:any)=>{if(!validTile(p))throw Error('This decision cannot be used for practice.');return p;}),seats:s.seats.map((seat:any)=>{
  const id=number(seat.id,0,3),wind=number(seat.wind,0,3);if(idsSeen.has(id)||winds.has(wind)||typeof seat.name!=='string'||seat.name.length>80||!Array.isArray(seat.river)||!Array.isArray(seat.melds))throw Error('This decision cannot be used for practice.');idsSeen.add(id);winds.add(wind);
  const river=seat.river.map((p:any)=>{if(typeof p!=='string'||!validTile(p.slice(0,2))||!/^(?:[mps]\d|z[1-7])[_*+=-]*$/.test(p))throw Error('This decision cannot be used for practice.');return p;});
  const melds=seat.melds.map((m:any)=>{if(typeof m!=='string'||!/^[mpsz][\d+=-]+$/.test(m))throw Error('This decision cannot be used for practice.');return m;});
  return {id,wind,name:seat.name,score:number(seat.score,-1000000),tiles:id===0?copy(owned):[],count:id===0?owned.length:number(seat.count,0,14),drawn:!!seat.drawn,melds:id===0?hand._fulou.slice():melds,river,riichi:!!seat.riichi};
 })};
 if(!Array.isArray(state.indicators)||state.indicators.length>5)throw Error('This decision cannot be used for practice.');
 return {decisionId:d.id,eventIndex:d.eventIndex,kind:d.kind,state,choices:legal,length:r.settings.length==='east'?'east':'south'};
}
export function startAttempt(task:PracticeTask):PracticeAttempt{return {task,selected:null,riichi:false,answer:null};}
export function tileChoice(a:PracticeAttempt,index:number):Choice|undefined{
 const p=a.task.state.seats.find(s=>s.id===0)?.tiles[index];if(!p)return;
 const code=p.code+(p.drawn?'_':'');return a.task.choices.find(c=>c.kind===(a.riichi?'riichi':'discard')&&c.tile===code);
}
export function selectPractice(a:PracticeAttempt,id:string):boolean{if(a.answer||!a.task.choices.some(c=>c.id===id))return false;a.selected=id;return true;}
export function confirmPractice(a:PracticeAttempt):boolean{if(a.answer)return false;const c=a.task.choices.find(c=>c.id===a.selected);if(!c)return false;a.answer=copy(c);return true;}
export function samePracticeMove(a:Choice,b:Choice):boolean{return ['dapai','hule','fulou','gang','daopai'].every(k=>(a.reply as any)[k]===(b.reply as any)[k]);}
