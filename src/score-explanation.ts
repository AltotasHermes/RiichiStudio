import M from '@kobalab/majiang-core';
import {splitTiles} from './model';
import {fuDetails,yakuLabel,yakuDescription} from './scoring';
import {t,numberText} from './i18n';
export interface ScoringGroup {raw:string;tiles:string[];winning:number;open:boolean;}
export interface ScoreEvidence {label:string;description:string;groups:number[];tiles?:{group:number;tile:number}[];indicators?:number[];ura?:boolean;}
const norm=(s:string)=>s.replace(/0/g,'5');
const key=(s:string)=>norm(s.replace(/[^mpsz\d]/g,''));
const triplet=(s:string)=>/^[mpsz](\d)\1\1/.test(s);
const closed=(s:string)=>/^[mpsz](\d)\1\1(?:\1|_!)?$/.test(s);
const kan=(s:string)=>/^[mpsz](\d)\1\1.*\1.*$/.test(s);
/** Match the engine's chosen decomposition to physical tiles, including red fives.
 * The winning copy is reserved before allocating otherwise identical tiles. */
export function scoringGroups(h:any):ScoringGroup[]{
 const ms=h.detail?.mianzi;if(!Array.isArray(ms)||!ms.length||ms.length>13||!ms.every((m:any)=>typeof m==='string'&&/^[mpsz][\d+=_!\-]+$/.test(m)))return [];
 try{
  const hand=M.Shoupai.fromString(h.shoupai),win=hand._zimo?.slice(0,2);const parts=h.shoupai.split(','),pool=splitTiles(parts[0]);
  const open=parts.slice(1).filter(Boolean);
  const groups:ScoringGroup[]=ms.map((raw:string)=>({raw,tiles:[],winning:-1,open:/[+=-](?!!)/.test(raw)}));
  for(const g of groups){if(g.open||kan(g.raw)&&!/[+=-]!/.test(g.raw)){const ix=open.findIndex((m:string)=>key(m)===key(g.raw));if(ix>=0){g.tiles=splitTiles(open.splice(ix,1)[0]);}}}
  const winning=groups.find(g=>g.raw.includes('!'));
  let reserved:string|undefined;
  if(winning&&win){const i=pool.lastIndexOf(win);if(i>=0)reserved=pool.splice(i,1)[0];}
  for(const g of groups){if(g.tiles.length)continue;const digits=[...g.raw.matchAll(/\d/g)];g.tiles=digits.map((m:any,i:number)=>{if(/[+=_\-]!/.test(g.raw.slice(m.index+1,m.index+3))){g.winning=i;if(reserved)return reserved;}const code=g.raw[0]+m[0],ix=pool.findIndex(p=>norm(p)===code);if(ix<0)throw Error('inconsistent scoring groups');return pool.splice(ix,1)[0];});}
  if(pool.length||open.length||groups.some(g=>g.tiles.length!==[...g.raw.matchAll(/\d/g)].length)||groups.reduce((n,g)=>n+g.tiles.length,0)!==splitTiles(h.shoupai).length)return [];
  return groups;
 }catch{return [];}
}
export function yakuEvidence(h:any,indicators:string[],name:string,groups=scoringGroups(h)):ScoreEvidence{
 const ms=groups.map(g=>g.raw),all=ms.map((_,i)=>i),indices=(fn:(m:string,i:number)=>boolean)=>all.filter(i=>fn(ms[i],i));
 const e:ScoreEvidence={label:yakuLabel(name),description:yakuDescription(name),groups:[]};
 const wind=name.match(/^(場風|自風|門風) ([東南西北])$/),dragon=({'翻牌 白':5,'翻牌 發':6,'翻牌 中':7} as Record<string,number>)[name];
 if(wind||dragon){const n=dragon||'東南西北'.indexOf(wind![2])+1;e.groups=indices(m=>triplet(m)&&m.startsWith('z'+n));}
 else if(['ドラ','裏ドラ','赤ドラ'].includes(name)){
  const ura=name==='裏ドラ',list=ura?h.fubaopai??[]:indicators;e.ura=ura;
  const dora=list.map((p:string)=>M.Shan.zhenbaopai(p));e.tiles=[];e.indicators=[];
  groups.forEach((g,i)=>g.tiles.forEach((p,j)=>{if(name==='赤ドラ'?p[1]==='0':dora.includes(norm(p))){e.tiles!.push({group:i,tile:j});dora.forEach((d:string,k:number)=>{if(name!=='赤ドラ'&&d===norm(p)&&!e.indicators!.includes(k))e.indicators!.push(k);});}}));
  e.description+=' '+t('Bonus tiles add han only when the hand already has a yaku. Repeated indicators can award more than one han for the same tile.');
 }
 else if(name==='一盃口'||name==='二盃口')e.groups=indices(m=>!triplet(m)&&ms.filter(x=>key(x)===key(m)).length>=2);
 else if(name==='一気通貫'){
  for(const suit of ['m','p','s'])if(['123','456','789'].every(n=>ms.some(m=>key(m)===suit+n))){e.groups=indices(m=>['123','456','789'].includes(key(m).slice(1))&&m[0]===suit);break;}
 }else if(name==='三色同順'||name==='三色同刻'){
  for(const m of ms){if(triplet(m)!==(name==='三色同刻'))continue;const pattern=key(m).slice(1,4);if(['m','p','s'].every(s=>ms.some(x=>key(x).slice(0,4)===s+pattern))){e.groups=indices(x=>key(x).slice(1,4)===pattern&&x[0]!=='z');break;}}
 }else if(name==='四暗刻単騎')e.groups=all;
 else if(name==='三暗刻'||name==='四暗刻')e.groups=indices(m=>triplet(m)&&closed(m));
 else if(name==='三槓子'||name==='四槓子')e.groups=indices(m=>kan(m));
 else if(['小三元','大三元'].includes(name))e.groups=indices(m=>/^z[567]/.test(m));
 else if(['小四喜','大四喜'].includes(name))e.groups=indices(m=>/^z[1234]/.test(m));
 else if(['平和','断幺九','混全帯幺九','対々和','混老頭','七対子','純全帯幺九','混一色','清一色','字一色','緑一色','清老頭','国士無双','国士無双十三面','九蓮宝燈','純正九蓮宝燈'].includes(name))e.groups=all;
 else if(['門前清自摸和','立直','ダブル立直','一発','槍槓','嶺上開花','海底摸月','河底撈魚','天和','地和'].includes(name))e.description+=' '+t('This yaku depends on the winning circumstances. It is not a separate tile combination.');
 if(!groups.length)e.description+=' '+t('Scoring groups are unavailable in this record. Tile highlighting is omitted.');
 return e;
}
export function scoreEvidence(h:any,indicators:string[],selection:string,groups=scoringGroups(h)):ScoreEvidence|undefined{
 if(selection.startsWith('yaku-')){const y=h.hupai?.[+selection.slice(5)];return y?yakuEvidence(h,indicators,y.name,groups):undefined;}
 if(selection.startsWith('fu-')&&selection!=='fu-total'){const rows=fuDetails(h),i=+selection.slice(3),r=rows[i];if(!r)return;
  let description=r.explanation;
  if(i===rows.length-1&&['Round up to next 10','Open hand minimum'].map(x=>t(x)).includes(r.label)){const subtotal=rows.slice(0,-1).reduce((n,x)=>n+x.fu,0);description+=' '+numberText(subtotal)+' → '+numberText(h.fu)+' '+t('fu')+'.';}
  return {label:r.label,description,groups:groups.length?r.groups:[]};
 }
 if(selection==='fu-total')return {label:t('Fu calculation'),description:!h.detail?.mianzi?t('This record contains the final fu total without its scoring groups.'):h.detail?.hudi?.pinghu&&h.detail.hudi.zimo?t('Pinfu tsumo stays at 20 fu. The usual self-draw fu is not added.'):h.detail?.mianzi?.length===7?t('Seven pairs always scores 25 fu. It is not rounded to 30.'):t('Add the listed fu contributions. A standard hand rounds its subtotal up to a multiple of 10.'),groups:[]};
}
