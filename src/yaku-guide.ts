import M from '@kobalab/majiang-core';
import {State,Settings,Seat,rules,splitTiles} from './model';
export type GuideReason='riichi'|'yakuhai'|'simples'|'flush'|'pairs'|'triplets'|'sequences'|'template'|'orphans'|'wait'|'score'|'shape';
export interface GuideWait {tile:string;unseen:number;ron:boolean;tsumo:boolean;}
export interface GuideItem {name:string;han:number|string;reason:GuideReason;distance?:number;needed?:number;suit?:string;tiles?:string[];waits?:GuideWait[];}
export interface YakuGuide {held:GuideItem[];targets:GuideItem[];dora:number;aka:number;closed:boolean;shanten:number;preview?:string;complete:boolean;furiten:boolean;deadWait:boolean;}
export interface GuideOptions {discardIndex?:number;canRiichi?:boolean;ronTile?:string;}
const suits=['m','p','s','z'];
const normal=(p:string)=>p.slice(0,2).replace('0','5');
const allTiles=suits.flatMap(s=>Array.from({length:s==='z'?7:9},(_,i)=>s+(i+1)));
const meldTiles=(meld:string)=>splitTiles(meld.replace(/[+=-]/g,''));
const digits=(m:string)=>meldTiles(m).map(normal).sort().join('');
const simple=(p:string)=>p[0]!=='z'&&p[1]!=='1'&&p[1]!=='9';
function asHand(seat:Seat,codes:string[]){const hand=new M.Shoupai(codes);hand._fulou=seat.melds.slice();hand._lizhi=seat.riichi;if(codes.length+seat.melds.length*3===14)hand._zimo=codes.at(-1);return hand;}
/** Uses only the human hand, rivers, open melds and visible indicators. */
export function visibleTiles(state:State):Record<string,number>{
 const seen:Record<string,number>={};const add=(p:string)=>{p=normal(p);seen[p]=(seen[p]??0)+1;};
 state.seats.find(s=>s.id===0)?.tiles.forEach(t=>add(t.code));state.indicators.forEach(add);
 for(const seat of state.seats){seat.river.filter(p=>!/[+=-]$/.test(p)).forEach(add);seat.melds.forEach(m=>meldTiles(m).forEach(add));}
 return seen;
}
function restricted(hand:any,allow:(p:string)=>boolean){
 if(hand._fulou.some((m:string)=>meldTiles(m).some(p=>!allow(normal(p)))))return Infinity;
 const copy=hand.clone();for(const s of suits)for(let n=1;n<copy._bingpai[s].length;n++)if(!allow(s+n))copy._bingpai[s][n]=0;
 for(const s of ['m','p','s'])if(!allow(s+'5'))copy._bingpai[s][0]=0;
 return M.Util.xiangting(copy);
}
function tripletDistance(hand:any){
 if(hand._fulou.some((m:string)=>new Set(meldTiles(m).map(normal)).size!==1))return Infinity;
 let sets=hand._fulou.length,pairs=0;
 for(const p of allTiles){const n=hand._bingpai[p[0]][+p[1]];if(n>=3)sets++;else if(n===2)pairs++;}
 pairs=Math.min(pairs,5-sets);return 8-sets*2-pairs;
}
/** Reserve a named sequence/set pattern, then estimate remaining standard shape.
 * This is structural guidance, not a win-probability or expected-value search. */
function patternDistance(hand:any,pattern:string[],seen:Record<string,number>):{distance:number;needed:number}|undefined{
 const remaining=pattern.slice(),copy=hand.clone(),fixed:string[]=[];
 for(const m of hand._fulou){const index=remaining.findIndex(wanted=>digits(wanted)===digits(m)||new Set(meldTiles(m).map(normal)).size===1&&digits(wanted)===meldTiles(m).slice(0,3).map(normal).sort().join(''));if(index>=0)remaining.splice(index,1);else fixed.push(m);}
 if(pattern.length+fixed.length>4)return;
 const required:Record<string,number>={};remaining.forEach(m=>meldTiles(m).forEach(p=>required[p]=(required[p]??0)+1));
 let needed=0;
 for(const [p,n]of Object.entries(required)){
  const have=copy._bingpai[p[0]][+p[1]],missing=Math.max(0,n-have);
  if(missing>Math.max(0,4-(seen[p]??0)))return;
  needed+=missing;copy._bingpai[p[0]][+p[1]]=Math.max(0,have-n);
  if(p[1]==='5')copy._bingpai[p[0]][0]=Math.min(copy._bingpai[p[0]][0],copy._bingpai[p[0]][5]);
 }
 copy._fulou=hand._fulou.concat(remaining);copy._zimo=null;
 return {distance:Math.max(0,M.Util.xiangting_yiban(copy)+needed),needed};
}
/** Maximum retained tiles in four disjoint sequence blocks plus a non-value pair.
 * Incomplete blocks are a proximity estimate; exact waits are scored separately. */
function pinfuDistance(hand:any,round:number,wind:number):number{
 if(hand._fulou.length)return Infinity;
 const counts=allTiles.map(p=>hand._bingpai[p[0]][+p[1]]),memo=new Map<string,number>();
 const overlap=(left:number[],slots:number):number=>{
  let i=left.findIndex((n,index)=>n>0&&index<27);if(i<0||!slots)return 0;
  const key=left.slice(0,27).join('')+'/'+slots,known=memo.get(key);if(known!==undefined)return known;
  left[i]--;let best=overlap(left,slots);best=Math.max(best,1+overlap(left,slots-1));
  const rank=i%9;
  for(const gap of [1,2])if(rank+gap<9&&left[i+gap]){left[i+gap]--;best=Math.max(best,2+overlap(left,slots-1));left[i+gap]++;}
  if(rank<7&&left[i+1]&&left[i+2]){left[i+1]--;left[i+2]--;best=Math.max(best,3+overlap(left,slots-1));left[i+1]++;left[i+2]++;}
  left[i]++;memo.set(key,best);return best;
 };
 let best=13;
 for(let i=0;i<34;i++){
  if(i>=27&&(i>=31||i===27+round||i===27+wind))continue;
  const used=Math.min(2,counts[i]);counts[i]-=used;best=Math.min(best,13-used-overlap(counts,4));counts[i]+=used;
 }
 return Math.max(0,best);
}
function bonus(seat:Seat,indicators:string[]){
 const codes=seat.tiles.map(t=>t.code).concat(seat.melds.flatMap(meldTiles));let dora=0;
 for(const indicator of indicators){const p=normal(indicator),n=+p[1],next=p[0]==='z'?(n<=4?n%4+1:(n-4)%3+5):n%9+1;dora+=codes.filter(c=>normal(c)===p[0]+next).length;}
 return {dora,aka:codes.filter(p=>p[1]==='0').length};
}
function waitYaku(hand:any,state:State,settings:Settings,seen:Record<string,number>,ronTile?:string):{items:GuideItem[];furiten:boolean;dead:boolean}{
 const shapeWaits:string[]=M.Util.tingpai(hand)??[],own=state.seats.find(s=>s.id===0)!;
 const furiten=own.river.some(p=>shapeWaits.includes(normal(p))),items=new Map<string,GuideItem>();let live=0;
 for(const p of shapeWaits){
  const unseen=Math.max(0,4-(seen[p]??0)),immediate=ronTile&&normal(ronTile)===p;
  if(!unseen&&!immediate)continue;live++;
  const param=M.Util.hule_param({rule:rules(settings),zhuangfeng:state.round,menfeng:own.wind,lizhi:own.riichi?1:0});
  const tsumo=M.Util.hule(hand.clone().zimo(p),null,param);
  const ronParam=M.Util.hule_param({rule:rules(settings),zhuangfeng:state.round,menfeng:own.wind,lizhi:own.riichi?1:0,qianggang:!!immediate&&!!state.event.gang,haidi:immediate&&!state.event.gang&&state.remaining===0?2:0});
  const ron=furiten?undefined:M.Util.hule(hand,p+'+',ronParam);
  for(const [mode,result]of [['tsumo',tsumo],['ron',ron]]as const){
   for(const y of result?.hupai??[]){if(['ドラ','赤ドラ','裏ドラ'].includes(y.name))continue;
    let item=items.get(y.name);if(!item){item={name:y.name,han:y.fanshu,reason:'wait',distance:0,waits:[]};items.set(y.name,item);}
    let wait=item.waits!.find(w=>w.tile===p);if(!wait){wait={tile:p,unseen,ron:false,tsumo:false};item.waits!.push(wait);}wait[mode]=true;
   }
  }
 }
 return {items:[...items.values()],furiten,dead:shapeWaits.length>0&&live===0};
}
export function analyzeYaku(state:State,settings:Settings,options:GuideOptions={}):YakuGuide|undefined{
 const own=state.seats.find(s=>s.id===0);if(!own?.tiles.length)return;
 const current=own.tiles.map(t=>t.code),preview=options.discardIndex===undefined?undefined:current.splice(options.discardIndex,1)[0];
 const hand=asHand(own,current),closed=hand.menqian,shanten=M.Util.xiangting(hand),seen=visibleTiles(state),extra=bonus({...own,tiles:current.map(code=>({code}))},state.indicators);
 const result:YakuGuide={held:[],targets:[],...extra,closed,shanten,preview,complete:false,furiten:false,deadWait:false};
 const held=result.held,targets:GuideItem[]=[];
 const add=(item:GuideItem)=>{if(item.distance!==undefined&&Number.isFinite(item.distance)&&item.distance<=Math.min(3,Math.max(0,shanten)+1)&&!held.some(h=>h.name===item.name))targets.push(item);};
 const exact=state.event?.hule;
 if(exact?.l===own.wind&&!preview){
  result.complete=true;result.dora=exact.hupai.find((y:any)=>y.name==='ドラ')?.fanshu??0;result.aka=exact.hupai.find((y:any)=>y.name==='赤ドラ')?.fanshu??0;result.held=exact.hupai.filter((y:any)=>!['ドラ','赤ドラ','裏ドラ'].includes(y.name)).map((y:any)=>({name:y.name,han:y.fanshu,reason:'score'}));return result;
 }
 const ownDraw=state.event?.zimo?.l===own.wind||state.event?.gangzimo?.l===own.wind;
 if(shanten===-1&&!preview&&ownDraw){
  const scored=M.Util.hule(hand,null,M.Util.hule_param({rule:rules(settings),zhuangfeng:state.round,menfeng:own.wind,lizhi:own.riichi?1:0,lingshang:!!state.event.gangzimo,haidi:!state.event.gangzimo&&state.remaining===0?1:0}));
  if(scored?.hupai?.length){result.complete=true;result.held=scored.hupai.filter((y:any)=>!['ドラ','赤ドラ','裏ドラ'].includes(y.name)).map((y:any)=>({name:y.name,han:y.fanshu,reason:'shape'}));return result;}
 }
 if(own.riichi)held.push({name:'立直',han:1,reason:'riichi'});
 const chars=['東','南','西','北'];
 for(const [n,name]of [[state.round+1,'場風 '+chars[state.round]],[own.wind+1,'自風 '+chars[own.wind]],[5,'翻牌 白'],[6,'翻牌 發'],[7,'翻牌 中']]as [number,string][]){
  const count=hand._bingpai.z[n],made=own.melds.some(m=>m[0]==='z'&&+m[1]===n);
  if(count>=3||made)held.push({name,han:1,reason:'yakuhai',tiles:['z'+n]});
  else if(!own.riichi&&count===2){const pattern=patternDistance(hand,['z'+String(n).repeat(3)],seen);if(pattern)add({name,han:1,reason:'yakuhai',...pattern,tiles:['z'+n]});}
 }
 const all=current.concat(own.melds.flatMap(meldTiles)).map(normal);
 if((closed||settings.kuitan)&&all.length&&all.every(simple))held.push({name:'断幺九',han:1,reason:'simples'});
 else if(!own.riichi&&(closed||settings.kuitan))add({name:'断幺九',han:1,reason:'simples',distance:restricted(hand,simple),needed:all.filter(p=>!simple(p)).length});
 const present=['m','p','s'].filter(s=>all.some(p=>p[0]===s));
 if(present.length===1){const honors=all.some(p=>p[0]==='z');held.push({name:honors?'混一色':'清一色',han:closed?(honors?3:6):(honors?2:5),reason:'flush',suit:present[0]});}
 if(!own.riichi){
  for(const s of ['m','p','s']){
   const count=all.filter(p=>p[0]===s).length;if(count<6)continue;
   const honors=all.some(p=>p[0]==='z');
   if(!held.some(h=>h.name==='混一色'||h.name==='清一色'))add({name:honors?'混一色':'清一色',han:closed?(honors?3:6):(honors?2:5),reason:'flush',suit:s,distance:restricted(hand,p=>p[0]===s||honors&&p[0]==='z'),needed:all.filter(p=>p[0]!==s&&!(honors&&p[0]==='z')).length});
   if(honors)add({name:'清一色',han:closed?6:5,reason:'flush',suit:s,distance:restricted(hand,p=>p[0]===s),needed:all.filter(p=>p[0]!==s).length});
  }
  let pairs=0,sets=own.melds.length;for(const p of allTiles){const n=hand._bingpai[p[0]][+p[1]];if(n>=2)pairs++;if(n>=3)sets++;}
  if(closed&&!own.melds.length)add({name:'平和',han:1,reason:'sequences',distance:pinfuDistance(hand,state.round,own.wind)});
  if(closed&&own.melds.length===0&&pairs>=4)add({name:'七対子',han:2,reason:'pairs',distance:M.Util.xiangting_qidui(hand),needed:Math.max(0,7-pairs)});
  if(sets+pairs>=4)add({name:'対々和',han:2,reason:'triplets',distance:tripletDistance(hand),needed:Math.max(0,4-sets)});
  const addPattern=(name:string,han:number|string,pattern:string[],closedOnly=false)=>{
   if(closedOnly&&!closed)return;const assessed=patternDistance(hand,pattern,seen);
   if(assessed&&assessed.needed<=2)add({name,han,reason:'template',...assessed,tiles:pattern.flatMap(meldTiles)});
  };
  for(const s of ['m','p','s']){
   addPattern('一気通貫',closed?2:1,[s+'123',s+'456',s+'789']);
   if(closed)for(let n=1;n<=7;n++)addPattern('一盃口',1,[s+n+(n+1)+(n+2),s+n+(n+1)+(n+2)],true);
  }
  for(let n=1;n<=7;n++)addPattern('三色同順',closed?2:1,['m','p','s'].map(s=>s+n+(n+1)+(n+2)));
  for(let n=1;n<=9;n++)addPattern('三色同刻',2,['m','p','s'].map(s=>s+String(n).repeat(3)));
  addPattern('大三元','*',['z555','z666','z777']);
  if(closed&&!own.melds.length){const d=M.Util.xiangting_guoshi(hand);if(d<=2)add({name:'国士無双',han:'*',reason:'orphans',distance:d});}
 }
 if(shanten===0&&!hand._zimo){
  const checked=waitYaku(hand,state,settings,seen,options.ronTile);result.furiten=checked.furiten;result.deadWait=checked.dead;
  // Exact engine-scored wait branches outrank speculative restructuring at tenpai.
  const rebuild=targets.filter(item=>(item.distance??0)>0);
  targets.splice(0,targets.length,...checked.items.filter(y=>!held.some(h=>h.name===y.name)));
  if(!checked.dead&&!checked.items.length&&!held.length)targets.push(...rebuild);
 }
 if(!own.riichi&&closed&&own.score>=1000&&state.remaining>=4&&!result.deadWait&&(options.canRiichi||!targets.length))targets.push({name:'立直',han:1,reason:'riichi',distance:Math.max(0,shanten)});
 // One row per yaku, keeping its closest structural route.
 const best=new Map<string,GuideItem>();for(const item of targets){const old=best.get(item.name);if(!old||(item.distance??0)<(old.distance??0)||(item.distance??0)===(old.distance??0)&&(item.needed??0)<(old.needed??0))best.set(item.name,item);}
 result.targets=[...best.values()].sort((a,b)=>(a.distance??0)-(b.distance??0)||(a.name==='立直'&&options.canRiichi?-1:b.name==='立直'&&options.canRiichi?1:0)||(+b.han||13)-(+a.han||13)||(a.needed??0)-(b.needed??0)||a.name.localeCompare(b.name));
 return result;
}
