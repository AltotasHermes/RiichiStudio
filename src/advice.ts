import M from '@kobalab/majiang-core';
import {tilesOf} from './model';
import type {Choice,Prompt} from './model';
import type {PolicyDecision} from './ai-provider';
export interface PolicyTrace {win:any[];calls:any[];kans:any[];discards:any[];}
export const emptyTrace=():PolicyTrace=>({win:[],calls:[],kans:[],discards:[]});

/** Run the opponent policy on the human AI's public-information model.
 * Recommendations must resolve to an offered choice, including meld/red-tile identity.
 * Selectors evaluate clones and caches; they never submit a game reply.
 */
export function recommendChoice(ai:any,prompt:Prompt,event:any,trace?:PolicyTrace):Choice|undefined {
 const find=(reply:string,value?:string)=>prompt.choices.find(c=>(c.reply as any)[reply]===value);
 if(prompt.kind==='call'){
  const ron=prompt.choices.find(c=>c.kind==='ron');
  if(ron){
   // The engine offered ron before Player.dapai/gang marked the tile as passed.
   // Async Hint runs afterwards. Restore that decision-time flag for this query.
   const owned=Object.prototype.hasOwnProperty.call(ai,'_neng_rong'),before=ai._neng_rong;
   try{ai._neng_rong=true;if(ai.select_hule(event.gang??event.dapai,!!event.gang,trace?.win))return ron;}
   finally{if(owned)ai._neng_rong=before;else delete ai._neng_rong;}
  }
  if(event.dapai&&prompt.choices.some(c=>!!c.reply.fulou)){
   const meld=ai.select_fulou(event.dapai,trace?.calls);
   if(meld){const choice=find('fulou',meld);if(choice)return choice;}
  }
  return prompt.choices.find(c=>c.kind==='pass');
 }
 if(prompt.kind!=='discard')return;
 if(prompt.choices.some(c=>c.kind==='tsumo')&&ai.select_hule(null,!!event.gangzimo,trace?.win))return prompt.choices.find(c=>c.kind==='tsumo');
 if(prompt.choices.some(c=>c.kind==='abort')&&ai.select_pingju())return prompt.choices.find(c=>c.kind==='abort');
 if(prompt.choices.some(c=>!!c.reply.gang)){
  const meld=ai.select_gang(trace?.kans);
  if(meld){const choice=find('gang',meld);if(choice)return choice;}
 }
 return find('dapai',ai.select_dapai(trace?.discards));
}

export type AdviceReason='mikiri'|'win'|'abort'|'riichi'|'kan'|'forced'|'defense'|'efficiency'|'attack'|'balance'|'call-value'|'call-route'|'pass-value'|'pass-defense'|'pass-route';
export interface AdviceOption {choice:Choice;shanten?:number;ukeire?:number;attack?:number;danger?:number;closed?:boolean;shapeDiscard?:string;probability?:number;}
export interface AdviceReport {version:1;promptId:number;choice:Choice;reason:AdviceReason;options:AdviceOption[];opensHand:boolean;keepsClosed:boolean;threat:boolean;engine?:'kobalab'|'mikiri';disposition?:PolicyDecision['disposition'];}
/** Old replay v1 files omit this optional field. Ignore malformed optional evidence. */
export function isAdviceReport(value:any):value is AdviceReport {
 const reasons=['mikiri','win','abort','riichi','kan','forced','defense','efficiency','attack','balance','call-value','call-route','pass-value','pass-defense','pass-route'];
 const validChoice=(c:any)=>c&&typeof c.id==='string'&&typeof c.label==='string'&&['discard','riichi','chi','pon','kan','ron','tsumo','pass','abort'].includes(c.kind)&&c.reply&&typeof c.reply==='object'&&(c.tile===undefined||/^[mpsz]\d_?$/.test(c.tile))&&(c.meld===undefined||/^[mpsz][\d+=-]+$/.test(c.meld));
 return !!value&&value.version===1&&Number.isInteger(value.promptId)&&reasons.includes(value.reason)&&
 (value.reason==='mikiri'?value.engine==='mikiri'&&['preferred','legal-alternative','no-action','forced'].includes(value.disposition):value.engine===undefined||value.engine==='kobalab')&&validChoice(value.choice)&&['opensHand','keepsClosed','threat'].every(k=>typeof value[k]==='boolean')&&Array.isArray(value.options)&&value.options.length>0&&value.options.length<=40&&value.options.every((o:any)=>o&&validChoice(o.choice)&&['shanten','ukeire','attack','danger'].every(k=>o[k]===undefined||typeof o[k]==='number'&&Number.isFinite(o[k]))&&(o.probability===undefined||value.engine==='mikiri'&&typeof o.probability==='number'&&Number.isFinite(o.probability)&&o.probability>=0&&o.probability<=1)&&(value.engine!=='mikiri'||o.attack===undefined&&o.danger===undefined)&&(o.shapeDiscard===undefined||/^[mpsz]\d_?$/.test(o.shapeDiscard)))&&value.options.some((o:any)=>o.choice.id===value.choice.id);
}
const finite=(value:unknown):number|undefined=>typeof value==='number'&&Number.isFinite(value)?value:undefined;
const norm=(p:string)=>p.slice(0,2).replace('0','5');
/** Visibility is constant across a hypothetical call or discard. The called tile is
 * already public; moving owned tiles into a meld does not reveal new copies.
 */
function visibleCounts(ai:any){
 const visible:Record<string,number>={};const add=(p:string)=>{const key=norm(p);visible[key]=(visible[key]??0)+1;};
 tilesOf(ai.shoupai).forEach(p=>add(p.code));ai.model.shan.baopai.forEach(add);
 for(const seat of [0,1,2,3]){
  ai.model.he[seat]._pai.filter((p:string)=>!/[+=-]$/.test(p)).forEach(add);
  ai.model.shoupai[seat]._fulou.forEach((m:string)=>{for(const n of m.slice(1).match(/\d/g)??[])add(m[0]+n);});
 }
 return visible;
}
export function explainAdvice(ai:any,prompt:Prompt,event:any):AdviceReport|undefined {
 const trace=emptyTrace(),choice=recommendChoice(ai,prompt,event,trace);if(!choice)return;
 return buildAdvice(ai,prompt,choice,trace);
}
/** Native preferences and structural figures are independent evidence. No
 * Kobalab selector or heuristic attack/danger estimate is invoked here. */
export function explainMikiriAdvice(ai:any,prompt:Prompt,decision:PolicyDecision):AdviceReport {
 const choice=prompt.choices.find(c=>c.id===decision.choice.id);
 if(decision.engine!=='mikiri'||!choice)throw Error('Mikiri recommendation does not match the current prompt');
 return buildAdvice(ai,prompt,choice,emptyTrace(),decision);
}
function buildAdvice(ai:any,prompt:Prompt,choice:Choice,trace:PolicyTrace,native?:PolicyDecision):AdviceReport {
 const visible=visibleCounts(ai),base=ai.shoupai,threat=ai.model.shoupai.some((s:any,l:number)=>l!==ai._menfeng&&s.lizhi);
 const shape=(h:any)=>({shanten:M.Util.xiangting(h),ukeire:M.Util.tingpai(h).reduce((n:number,p:string)=>n+Math.max(0,4-(visible[norm(p)]??0)),0)});
 const options:AdviceOption[]=prompt.choices.map(c=>{
  const result:AdviceOption={choice:c};let policy:any;
  const probability=native?.options.find(o=>o.choice.id===c.id)?.probability;
  if(probability!==undefined)result.probability=probability;
  if(c.kind==='ron'||c.kind==='tsumo'){result.shanten=-1;return result;}
  if(c.kind==='abort')return result;
  let h=base.clone();
  if(c.reply.dapai){const discard=c.tile??c.reply.dapai.replace('*','');h.dapai(discard);Object.assign(result,shape(h));policy=trace.discards.find(i=>!i.m&&i.p===discard.slice(0,2));}
  else if(c.reply.fulou){
   h.fulou(c.reply.fulou);policy=trace.calls.find(i=>i.m===c.meld);
   // Pon/chi must be followed by a legal discard. The comparison uses the
   // structurally best continuation, not a promise about the AI's next move.
   if(!/^[mpsz]\d{4}/.test(c.reply.fulou)){
    const candidates=ai.get_dapai(h).map((p:string)=>({...shape(h.clone().dapai(p)),p})).sort((a:any,b:any)=>a.shanten-b.shanten||b.ukeire-a.ukeire);
    if(candidates[0]){Object.assign(result,{shanten:candidates[0].shanten,ukeire:candidates[0].ukeire});result.shapeDiscard=candidates[0].p;}
   }else Object.assign(result,shape(h));
  }else if(c.reply.gang){h.gang(c.reply.gang);Object.assign(result,shape(h));policy=trace.kans.find(i=>i.m===c.meld);}
  else{Object.assign(result,shape(h));policy=trace.calls.find(i=>i.m==='');}
  result.closed=h.menqian;if(!native){result.attack=finite(policy?.ev);result.danger=finite(policy?.weixian);}return result;
 });
 const selected=options.find(o=>o.choice.id===choice.id)!;
 let reason:AdviceReason='balance';
 if(native)reason='mikiri';
 else if(choice.kind==='ron'||choice.kind==='tsumo')reason='win';
 else if(choice.kind==='abort')reason='abort';
 else if(choice.kind==='riichi')reason='riichi';
 else if(choice.kind==='kan')reason='kan';
 else if(choice.kind==='pass'){
  const baseline=trace.calls.find(i=>i.m===''),calls=trace.calls.filter(i=>i.m);
  reason=baseline&&finite(baseline.ev)!==undefined&&calls.length&&calls.every(i=>finite(i.ev)!==undefined&&i.ev<=baseline.ev+1e-7)?'pass-value':threat&&M.Util.xiangting(base)>=3?'pass-defense':'pass-route';
 }else if(choice.reply.fulou){const baseline=trace.calls.find(i=>i.m==='');reason=selected.attack!==undefined&&finite(baseline?.ev)!==undefined&&selected.attack>baseline.ev+1e-7?'call-value':'call-route';}
 else if(base.lizhi)reason='forced';
 else{
  const discards=options.filter(o=>o.choice.kind==='discard');
  const min=Math.min(...discards.map(o=>o.shanten??Infinity)),max=Math.max(...discards.filter(o=>o.shanten===min).map(o=>o.ukeire??0));
  const higherAttack=options.some(o=>o.attack!==undefined&&selected.attack!==undefined&&o.attack>selected.attack+1e-7&&o.danger!==undefined&&selected.danger!==undefined&&o.danger>selected.danger);
  if(threat&&selected.danger!==undefined&&higherAttack)reason='defense';
  else if(selected.shanten===min&&selected.ukeire===max)reason='efficiency';
  else if(selected.attack!==undefined&&trace.discards.filter(i=>finite(i.ev)!==undefined).length>1&&trace.discards.every(i=>finite(i.ev)===undefined||i.ev<=selected.attack!+1e-7))reason='attack';
 }
 return {version:1,promptId:prompt.id,choice,reason,options,opensHand:!!base.menqian&&selected.closed===false,keepsClosed:!!base.menqian&&choice.kind==='pass',threat,...(native?{engine:'mikiri' as const,disposition:native.disposition}:{})};
}
