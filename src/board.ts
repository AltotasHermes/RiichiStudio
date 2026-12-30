import {t,windName,numberText} from './i18n';
import {asset,tileName} from './model';
import type {State,Seat} from './model';
export type BoardPosition='south'|'east'|'north'|'west';
export interface MeldSlot {code:string;sideways:boolean;stacked?:string;back?:boolean;}
export interface MeldLayout {kind:'Chi'|'Pon'|'Open kan'|'Added kan'|'Concealed kan';source:'-'|'='|'+'|null;slots:MeldSlot[];}
const escape=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function boardPosition(wind:number,ownWind:number):BoardPosition{return (['south','east','north','west'] as const)[(wind-ownWind+4)%4];}
/** Decode source markers independently of tile order, including red fives. */
export function meldLayout(meld:string,hideClosed=true):MeldLayout {
 const suit=meld[0],tokens=Array.from(meld.slice(1).matchAll(/(\d)([+=-]?)/g),m=>({code:suit+m[1],source:m[2]}));
 const called=tokens.findIndex(t=>!!t.source),source=called>=0?tokens[called].source as '-'|'='|'+':null;
 if(!source){
  const codes=tokens.map(t=>t.code);
  // Keep a red five on a visible inner face of a concealed kan.
  const red=codes.findIndex(p=>p[1]==='0');if(red===0||red===3)[codes[red],codes[1]]=[codes[1],codes[red]];
  return {kind:'Concealed kan',source:null,slots:codes.map((code,i)=>({code,sideways:false,back:hideClosed&&(i===0||i===3)}))};
 }
 const sequence=new Set(tokens.map(t=>t.code.replace('0','5'))).size>1;
 const added=!sequence&&tokens.length===4&&called===2;
 const kind=sequence?'Chi':added?'Added kan':tokens.length===4?'Open kan':'Pon';
 const base=tokens.filter((_,i)=>i!==called&&!(added&&i===3)).map(t=>({code:t.code,sideways:false} as MeldSlot));
 // Chi always has the claimed tile at the left. Other calls encode the discarder.
 const slot=sequence||source==='-'?0:source==='='?1:base.length;
 base.splice(slot,0,{code:tokens[called].code,sideways:true,...(added?{stacked:tokens[3].code}:{})});
 return {kind,source,slots:base};
}
export interface RiverTile {code:string;sideways:boolean;originalIndex:number;}
export function riverTiles(river:string[]):RiverTile[]{
 const out:RiverTile[]=[];let declarationPending=false;
 river.forEach((p,originalIndex)=>{
  if(p.includes('*'))declarationPending=true;
  if(/[+=-]$/.test(p))return;
  out.push({code:p.slice(0,2),sideways:declarationPending,originalIndex});declarationPending=false;
 });return out;
}
function face(code:string,classes=''){return `<span class="tile tile-face ${classes}"><img src="${asset(code)}" alt="${escape(code==='_'?t("Concealed tile"):tileName(code))}" draggable="false"></span>`;}
export function meldMarkup(meld:string,hideClosed=false):string {
 const layout=meldLayout(meld,hideClosed),direction=layout.source?({'-':t("left player"),'=':t("opposite player"),'+':t("right player")}[layout.source]):'';
 return `<span class="meld meld-group" data-kind="${layout.kind}" data-source="${layout.source??''}" title="${escape(t(layout.kind)+(direction?' '+t('from')+' '+direction:''))}" aria-label="${escape(t(layout.kind)+(direction?' '+t('from')+' '+direction:''))}">${layout.slots.map((t,i)=>`<span class="meld-slot ${t.sideways?'is-called':''} ${t.stacked?'is-stack':''}" data-slot="${i}">${face(t.back?'_':t.code,t.sideways?'turned-face':t.back?'tile-back':'')}${t.stacked?face(t.stacked,'turned-face stacked-face'):''}</span>`).join('')}</span>`;
}
function riverMarkup(seat:Seat,event:any){
 const tiles=riverTiles(seat.river),rows:string[]=[];
 for(let start=0;start<tiles.length;start+=6)rows.push(`<div class="river-row">${tiles.slice(start,start+6).map(t=>`<span class="river-slot ${t.sideways?'is-sideways':''} ${event.dapai?.l===seat.wind&&t.originalIndex===seat.river.length-1?'is-latest':''}" data-discard-index="${t.originalIndex}" title="${escape(tileName(t.code))}">${face(t.code,t.sideways?'turned-face':'')}</span>`).join('')}</div>`);
 return `<div class="board-river" data-owner="${seat.id}" aria-label="${escape(seat.name)} ${t("discards")}">${rows.join('')}</div>`;
}
function concealedMarkup(seat:Seat,reveal:boolean){
 if(seat.id===0)return '<div class="board-hand player-hand-space" aria-hidden="true"></div>';
 const count=seat.count;
 return `<div class="board-hand ${reveal?'revealed':'concealed'}" data-owner="${seat.id}" aria-label="${escape(seat.name)} ${reveal?t("hand"):t("concealed hand")}">${Array.from({length:count},(_,i)=>{
  const known=reveal?seat.tiles[i]:undefined,drawn=known?.drawn||(!reveal&&seat.drawn&&i===count-1);
  return `<span class="opponent-tile ${drawn?'is-drawn':''}">${face(known?.code??'_',known?'':'tile-back')}</span>`;
 }).join('')}</div>`;
}
function seatLabel(seat:Seat,p:BoardPosition,active:number){return `<div class="board-seat-label ${p} ${active===seat.wind?'active':''}" data-owner="${seat.id}"><div class="wind-badge">${windName(seat.wind)[0]}</div><div class="board-seat-copy"><div class="seat-name" title="${escape(seat.name)}">${escape(seat.name)}</div><div class="seat-score">${numberText(seat.score)}</div>${seat.riichi?`<div class="riichi-mark" title="${t("Riichi declared")}"></div>`:''}</div></div>`;}
export function boardMarkup(s:State,options:{replay:boolean;reveal:boolean;length:'east'|'south'}):string {
 const own=s.ownWind;
 return `<div class="table"><div class="board-world">${s.seats.map(seat=>{
  const p=boardPosition(seat.wind,own);
  return `<section class="board-seat-plane ${p}" data-owner="${seat.id}" data-wind="${seat.wind}" aria-label="${escape(seat.name)} ${t("table area")}">${riverMarkup(seat,s.event)}<div class="board-rail"><div class="board-hand-region">${concealedMarkup(seat,options.replay&&options.reveal)}</div><div class="board-melds" data-owner="${seat.id}" aria-label="${escape(seat.name)} ${t("melds")}">${seat.melds.map(m=>meldMarkup(m,true)).join('')}</div></div></section>`;
 }).join('')}<div class="board-center" aria-label="${t("Round compass")}"><div class="board-round">${windName(s.round)} ${s.hand+1}</div><div class="board-counters">${s.honba} ${t("honba")} · ${s.sticks} ${t("sticks")}</div><div class="board-remaining"><b>${s.remaining}</b>${t(" tiles left")}</div><div class="board-dora-label">${t("Dora indicators")}</div><div class="board-dora">${s.indicators.map(p=>face(p)).join('')}${Array.from({length:Math.max(0,5-s.indicators.length)},()=>face('_','tile-back')).join('')}</div></div></div>${s.seats.map(seat=>seatLabel(seat,boardPosition(seat.wind,own),s.active)).join('')}${options.replay?`<div class="board-mode">${t("REPLAY")}</div>`:''}</div>`;
}
