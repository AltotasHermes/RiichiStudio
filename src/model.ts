import type {MikiriProfiles} from './mikiri-profiles';
import {t,windName} from './i18n';
import M from '@kobalab/majiang-core';
export type Reply = {dapai?: string; hule?: string; fulou?: string; gang?: string; daopai?: string};
export interface Settings { name: string; length: 'east'|'south'; aka: boolean; kuitan: boolean; speed: number; seed: string; aiEngine?: 'kobalab'|'mikiri'; mikiriProfiles?: MikiriProfiles; }
export const defaults: Settings = {name:'You',length:'south',aka:true,kuitan:true,speed:480,seed:'',aiEngine:'kobalab'};
export const winds = ['East','South','West','North'];
export const names = ['You','Sora','Ren','Aki'];
export const VERSION = '1.1.0';
export const RULES_URL = 'https://tenhou.net/man/';
export function rules(s: Settings = defaults) {
 return M.rule({'場数':s.length === 'east' ? 1 : 2,'延長戦方式':2,'ダブル役満あり':false,
  '順位点':['20.0','10.0','-10.0','-20.0'],'赤牌':s.aka ? {m:1,p:1,s:1} : {m:0,p:0,s:0},
  'クイタンあり':s.kuitan});
}
export function seededRandom(seed: string) {
 let h=2166136261;
 for(const ch of seed) h=Math.imul(h^ch.charCodeAt(0),16777619);
 return () => { h+=0x6D2B79F5; let t=h; t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296; };
}
export interface Tile { code:string; drawn?:boolean; }
export function tilesOf(hand:any): Tile[] {
 if(!hand) return [];
 const out: Tile[]=[];
 for(const s of ['m','p','s','z']) for(let n=1;n<=(s==='z'?7:9);n++) {
  let count=hand._bingpai[s][n];
  if(n===5 && s!=='z') {for(let i=0;i<hand._bingpai[s][0];i++)out.push({code:s+'0'});count-=hand._bingpai[s][0];}
  for(let i=0;i<count;i++)out.push({code:s+n});
 }
 if(hand._zimo?.length===2) { const ix=out.map(x=>x.code).lastIndexOf(hand._zimo);if(ix>=0) out.push({...out.splice(ix,1)[0],drawn:true}); }
 return out;
}
/** A call marker can occur inside a chi or an added kan, before more tiles. */
export function splitTiles(str:string):string[] {const out:string[]=[]; for(const m of str.replace(/[+=-]/g,'').matchAll(/([mpsz])(\d+)/g)) for(const n of m[2])out.push(m[1]+n);return out;}
export function tileName(code:string):string {
 const p=code.slice(0,2),n=p[1];
 return p[0]==='z' ? t(['East','South','West','North','White dragon','Green dragon','Red dragon'][+n-1]) : (n==='0'?t('Red 5'):n)+' '+t(({m:'characters',p:'circles',s:'bamboo'} as any)[p[0]]);
}
export function asset(code:string):string {
 if(code==='_')return 'tiles/Back.svg';
 const p=code.slice(0,2);
 if(p[0]==='z') return 'tiles/'+['Ton','Nan','Shaa','Pei','Haku','Hatsu','Chun'][+p[1]-1]+'.svg';
 return 'tiles/'+({m:'Man',p:'Pin',s:'Sou'} as any)[p[0]]+(p[1]==='0'?'5-Dora':p[1])+'.svg';
}
export interface Seat {id:number;name:string;wind:number;score:number;tiles:Tile[];count:number;drawn?:boolean;melds:string[];river:string[];riichi:boolean;}
export interface State {round:number;hand:number;honba:number;sticks:number;remaining:number;indicators:string[];seats:Seat[];ownWind:number;active:number;event:any;stage:string;}
export function snapshot(model:any, event:any={}, reveal=false):State {
 const ownWind=model.player_id.indexOf(0);
 return {round:model.zhuangfeng,hand:model.jushu,honba:model.changbang,sticks:model.lizhibang,
  remaining:model.shan?.paishu??70,indicators:model.shan?.baopai??[],ownWind,active:model.lunban??-1,event,stage:Object.keys(event)[0]||'qipai',
  seats:[0,1,2,3].map(l=>{const h=model.shoupai[l],id=model.player_id[l];return {
   id,wind:l,name:model.player[id],score:model.defen[id],tiles:reveal||id===0?tilesOf(h):[],count:tilesOf(h).length,drawn:!!h?._zimo&&h._zimo.length===2,
   melds:h?._fulou?.slice()??[],river:model.he[l]?._pai?.slice()??[],riichi:!!h?.lizhi};})};
}
export interface Choice {id:string;kind:'discard'|'riichi'|'chi'|'pon'|'kan'|'ron'|'tsumo'|'pass'|'abort'|'continue';label:string;reply:Reply;tile?:string;meld?:string;}
export interface Prompt {id:number;kind:'discard'|'call'|'result'|'end';choices:Choice[];analysis?:Candidate[];result?:any;automatic?:true;}
// The Game already filtered legal actions. Only a sole exact drawn-tile
// discard while riichi is active can be automated, even after rinshan.
export function isAutomaticRiichiDiscard(riichi:boolean,drawn:string,choices:ReadonlyArray<Omit<Choice,'id'>>):boolean {
 return riichi&&/^(?:[mps][0-9]|z[1-7])$/.test(drawn)&&choices.length===1&&choices[0].kind==='discard'&&choices[0].tile===drawn+'_'&&choices[0].reply.dapai===drawn+'_';
}
export interface Candidate {discard:string;shanten:number;ukeire:number;improves:{tile:string;unseen:number}[];safeAgainst:string[];}
function norm(p:string) {return p.slice(0,2).replace('0','5');}
export function analyze(hand:any,model:any,ownWind:number,legal:string[]):Candidate[] {
 const visible:Record<string,number>={};
 const add=(p:string)=>{p=norm(p);visible[p]=(visible[p]||0)+1;};
 tilesOf(hand).forEach(t=>add(t.code));
 model.shan.baopai.forEach(add);
 for(let l=0;l<4;l++){
  // Claimed river tiles also appear in melds and must be counted once.
  model.he[l]._pai.filter((p:string)=>!/[+=-]$/.test(p)).forEach(add);
  model.shoupai[l]._fulou.forEach((m:string)=>splitTiles(m.replace(/[+=-]/g,'')).forEach(add));
 }
 return legal.map(discard=>{
  const h=hand.clone().dapai(discard);const shanten=M.Util.xiangting(h);
  const improves=M.Util.tingpai(h).map((tile:string)=>({tile,unseen:Math.max(0,4-(visible[norm(tile)]||0))}));
  const safeAgainst=model.shoupai.flatMap((s:any,l:number)=>l!==ownWind&&s.lizhi&&model.he[l].find(discard)?[model.player[model.player_id[l]]]:[]);
  return {discard,shanten,ukeire:improves.reduce((n:number,x:any)=>n+x.unseen,0),improves,safeAgainst};
 }).sort((a:Candidate,b:Candidate)=>a.shanten-b.shanten||b.ukeire-a.ukeire);
}
export function replayState(replay:Replay,index:number,reveal:boolean):State {
 const b=new M.Board({title:replay.title,player:replay.players,qijia:replay.qijia});
 let event:any={};
 for(let i=0;i<=index;i++) {
  event=replay.events[i];const key=Object.keys(event)[0];
  if(key==='qipai') b.qipai(event[key]);
  else if(key==='gangzimo') b.zimo(event[key]);
  else if(key==='hule'||key==='pingju') {b[key](event[key]);b.last();b._fenpei=null;}
  else if(typeof b[key]==='function')b[key](event[key]);
 }
 return snapshot(b,event,reveal);
}
export interface EngineDiagnostics {profile:string;queries:number;preferred:number;forced:number;legalAlternative:number;noAction:number;advisorQueries?:number;}
export interface Replay {format:'riichi-studio-replay';version:1;appVersion:string;matchId?:string;createdAt:string;title:string;players:string[];qijia:number;settings:Settings;rules:any;status:'in-progress'|'complete';events:any[];decisions:any[];walls:string[][];paipu:any;legend:any;engineDiagnostics?:EngineDiagnostics;}
export function validateReplay(value:any):Replay {
 if(!value||value.format!=='riichi-studio-replay'||value.version!==1)throw Error(t('This is not a Riichi Studio replay v1.'));
 if(!Array.isArray(value.events)||!value.events.length||value.events.length>20000||!value.events[0].qipai)throw Error(t('The replay event stream is invalid.'));
 if(!Array.isArray(value.players)||value.players.length!==4||value.players.some((x:any)=>typeof x!=='string'||x.length>80))throw Error(t('Invalid player list.'));
 if(!Number.isInteger(value.qijia)||value.qijia<0||value.qijia>3)throw Error(t('Invalid initial dealer.'));
 const b=new M.Board({title:value.title,player:value.players,qijia:value.qijia});
 const allowed=['qipai','zimo','dapai','fulou','gang','gangzimo','kaigang','hule','pingju','jieju'];
 for(const event of value.events){
  if(!event||Object.keys(event).length!==1)throw Error(t('Invalid replay event.'));
  const key=Object.keys(event)[0],d=event[key];
  if(!allowed.includes(key)||!d||typeof d!=='object')throw Error(t('Unsupported replay event.'));
  if('l' in d&&(!Number.isInteger(d.l)||d.l<0||d.l>3))throw Error(t('Invalid seat.'));
  if(key==='gangzimo')b.zimo(d);
  else if(key==='hule'||key==='pingju'){b[key](d);b.last();b._fenpei=null;}
  else b[key](d);
 }
 return value;
}
export function eventLabel(e:any,players:string[]=names,state?:State):string {
 const k=Object.keys(e)[0],d=e[k];
 const actor=state?.seats.find(s=>s.wind===d?.l)?.name??t('Player');
 if(k==='qipai')return windName(d.zhuangfeng)+' '+(d.jushu+1)+' · '+t('new hand');
 if(k==='zimo'||k==='gangzimo')return actor+' '+t('draws')+(k==='gangzimo'?' '+t('a replacement tile'):'');
 if(k==='dapai')return actor+' '+t('discards')+' '+tileName(d.p)+(d.p.includes('*')?' · '+t('Riichi'):'');
 if(k==='fulou')return actor+' '+t('calls')+' '+t(new Set(d.m.match(/\d/g)).size===1?'Pon / Kan':'Chi');
 if(k==='gang')return actor+' '+t('declares Kan');
 if(k==='kaigang')return t('New dora indicator');
 if(k==='hule')return actor+' '+t('wins by')+' '+t(d.baojia==null?'Tsumo':'Ron');
 if(k==='pingju')return t(d.name?drawNames[d.name]??d.name:'Exhaustive draw');
 if(k==='jieju')return t('Match complete');
 return t('Ready');
}
export const drawNames:Record<string,string>={'荒牌平局':'Exhaustive draw','流し満貫':'Nagashi mangan','九種九牌':'Nine terminals abort','三家和':'Triple ron abort','四家立直':'Four riichi abort','四風連打':'Four winds abort','四開槓':'Four kans abort'};
