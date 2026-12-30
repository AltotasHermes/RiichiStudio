import AI from '@kobalab/majiang-ai';
import type {Replay,Prompt,Choice} from './model';
import {explainAdvice,explainMikiriAdvice,isAdviceReport} from './advice';
import type {AdviceReport} from './advice';
import type {EngineId,PolicyChoice,PolicyProvider} from './ai-provider';
export type StudyKind='win'|'defense'|'attack'|'shape'|'call'|'alternative';
export interface StudyEpisode {decisionId:number;eventIndex:number;handStart:number;round:number;hand:number;honba:number;kind:StudyKind;choice:Choice;report:AdviceReport;recorded:boolean;priority:number;}
export interface MatchStudy {version:1;engine:EngineId;total:number;analyzed:number;skipped:number;differences:number;episodes:StudyEpisode[];reports:{decisionId:number;report:AdviceReport;recorded:boolean}[];}
export function sameReply(a:Choice,b:Choice){return ['dapai','hule','fulou','gang','daopai'].every(k=>(a.reply as any)[k]===(b.reply as any)[k]);}
export function studyDifference(choice:Choice,report:AdviceReport):{kind:StudyKind;priority:number}|undefined{
 if(sameReply(choice,report.choice))return;
 const played=choice.reply.dapai,suggested=report.choice.reply.dapai;if(played&&suggested&&played.replace('_','')===suggested.replace('_',''))return;
 const a=report.options.find(o=>sameReply(o.choice,choice)),b=report.options.find(o=>sameReply(o.choice,report.choice));
 if(['ron','tsumo'].includes(report.choice.kind))return {kind:'win',priority:100};
 if(report.threat&&a?.danger!==undefined&&b?.danger!==undefined&&a.danger>b.danger)return {kind:'defense',priority:70+(a.danger-b.danger)/Math.max(1,a.danger,b.danger)};
 if(a?.attack!==undefined&&b?.attack!==undefined&&b.attack>a.attack){const gap=(b.attack-a.attack)/Math.max(1,Math.abs(a.attack),Math.abs(b.attack));if(gap>=.15)return {kind:'attack',priority:50+gap};}
 if(report.engine==='mikiri'&&a?.probability!==undefined&&b?.probability!==undefined&&b.probability-a.probability>=.15)return {kind:'alternative',priority:45+b.probability-a.probability};
 if(a?.shanten!==undefined&&b?.shanten!==undefined&&(a.shanten>b.shanten||a.shanten===b.shanten&&(b.ukeire??0)>(a.ukeire??0)))return {kind:'shape',priority:30+(a.shanten-b.shanten)*2+Math.min(1,((b.ukeire??0)-(a.ukeire??0))/20)};
 if(['chi','pon','kan','pass'].includes(choice.kind)||['chi','pon','kan','pass'].includes(report.choice.kind))return {kind:'call',priority:20};
 return {kind:'alternative',priority:10};
}
class ReviewAI extends AI {
 inspect:()=>void=()=>{};
 action_kaiju(){} action_qipai(){} action_zimo(){this.inspect();} action_dapai(){this.inspect();} action_fulou(){this.inspect();} action_gang(){this.inspect();} action_hule(){} action_pingju(){} action_jieju(){}
}
/** Feed only messages the human could receive. Hidden hands and draw identities
 * never reach the AI. Inspect during the action callback, before furiten updates. */
export function publicReviewMessage(event:any,qijia:number,ownWind=-1):any|undefined{
 if(event.qipai){const q=event.qipai,own=(8-qijia-q.jushu)%4;return {qipai:{zhuangfeng:q.zhuangfeng,jushu:q.jushu,changbang:q.changbang,lizhibang:q.lizhibang,defen:q.defen.slice(),baopai:q.baopai,shoupai:q.shoupai.map((h:string,l:number)=>l===own?h:'')}};}
 if(event.zimo||event.gangzimo){const key=event.zimo?'zimo':'gangzimo',d=event[key];return {[key]:d.l===ownWind?{l:d.l,p:d.p}:{l:d.l}};}
 if(event.dapai||event.fulou||event.gang||event.kaigang)return JSON.parse(JSON.stringify(event));
}
export function reportEngine(report:AdviceReport):EngineId{return report.engine==='mikiri'?'mikiri':'kobalab';}
/** Reuse only matching profile evidence. An imported recording from another
 * engine remains in the replay unchanged, never masquerades as a recalculation. */
export async function analyzeMatch(r:Replay,progress:(done:number,total:number)=>void=()=>{},yieldTask:()=>Promise<void>=()=>new Promise(resolve=>setTimeout(resolve,0)),provider?:PolicyProvider):Promise<MatchStudy>{
 const engine=provider?.id??'kobalab';
 if(engine==='mikiri'&&(!r.settings?.aka||r.settings.kuitan===false))throw Error('Mikiri requires red fives and open tanyao.');
 const decisions=Array.isArray(r.decisions)?r.decisions.filter(d=>d?.automatic!==true):[],eligible=decisions.slice(0,2000),byEvent=new Map<number,any[]>();
 for(const d of eligible)if(Number.isInteger(d?.eventIndex)&&d.eventIndex>=0&&d.eventIndex<r.events.length){const list=byEvent.get(d.eventIndex)??[];list.push(d);byEvent.set(d.eventIndex,list);}
 const out:MatchStudy={version:1,engine,total:decisions.length,analyzed:0,skipped:0,differences:0,episodes:[],reports:[]},episodes:StudyEpisode[]=[];
 const ai=new ReviewAI();ai.action({kaiju:{id:0,rule:r.rules,title:r.title,player:r.players,qijia:r.qijia}});
 let handStart=0,visited=0;
 const commit=(d:any,report:AdviceReport|undefined,recorded:boolean)=>{
  if(!report||!isAdviceReport(report)||reportEngine(report)!==engine)return;
  out.analyzed++;out.reports.push({decisionId:d.id,report,recorded});
  const difference=studyDifference(d.choice,report);if(!difference)return;out.differences++;
  episodes.push({decisionId:d.id,eventIndex:d.eventIndex,handStart,round:ai.model.zhuangfeng,hand:ai.model.jushu,honba:ai.model.changbang,choice:d.choice,report,recorded,...difference});
 };
 for(let i=0;i<r.events.length;i++){
  const event=r.events[i];if(event.qipai)handStart=i;
  // Core notifies dora before the action callback even though the replay
  // records the triggering event first. Match the precise decision boundary.
  let boundary=i;
  if((event.gangzimo||event.dapai||event.gang)&&r.events[i+1]?.kaigang){
   ai.action(publicReviewMessage(r.events[i+1],r.qijia,ai._menfeng));boundary=++i;
  }
  const msg=publicReviewMessage(event,r.qijia,ai._menfeng);
  const list=byEvent.get(boundary)??[],d=list.length===1?list[0]:undefined;
  let job:Promise<void>|undefined;
  ai.inspect=()=>{
   try{
    if(!d||!Number.isInteger(d.id)||!['discard','call'].includes(d.kind)||!Array.isArray(d.legalChoices)||!d.legalChoices.length||d.legalChoices.length>40||d.seat!==ai._menfeng||!d.choice?.reply||d.hand!==ai.shoupai.toString())return;
    const turn=event.zimo??event.gangzimo??event.fulou,call=event.dapai??event.gang;
    if(d.kind==='discard'?turn?.l!==ai._menfeng:!call||call.l===ai._menfeng)return;
    const prompt:Prompt={id:d.id,kind:d.kind,choices:d.legalChoices,analysis:d.alternatives};
    const kinds=['discard','riichi','chi','pon','kan','ron','tsumo','pass','abort'];
    if(prompt.choices.some(c=>!c||typeof c.id!=='string'||typeof c.label!=='string'||!kinds.includes(c.kind)||!c.reply)||new Set(prompt.choices.map(c=>c.id)).size!==prompt.choices.length||!prompt.choices.some(c=>sameReply(c,d.choice)))return;
    const recorded=isAdviceReport(d.adviceReport)&&reportEngine(d.adviceReport)===engine&&d.adviceReport.promptId===d.id&&prompt.choices.some(c=>sameReply(c,d.adviceReport.choice));
    if(recorded){commit(d,d.adviceReport,true);return;}
    if(engine==='mikiri'){
     const choices=prompt.choices.filter((c):c is Choice&PolicyChoice=>c.kind!=='continue');
     // Do not advance public state until the inference and structural
     // comparison are complete. Native failures propagate to the UI.
     job=provider!.decide({playerId:0,choices,replay:{qijia:r.qijia,players:r.players,settings:r.settings,events:r.events.slice(0,boundary+1)}}).then(decision=>{
      try{commit(d,explainMikiriAdvice(ai,prompt,decision),false);}catch{/* Invalid recorded shape. */}
     });
    }else commit(d,explainAdvice(ai,prompt,event),false);
   }catch{/* Skip unusable comparison, continue replay. */}
  };
  if(msg){try{ai.action(msg,()=>{});}catch{/* A damaged event cannot produce a comparison. */}}
  if(job)await job;
  visited+=list.length;
  if(list.length||i%30===0){progress(visited,out.total);await yieldTask();}
 }
 out.skipped=out.total-out.analyzed;
 episodes.sort((a,b)=>b.priority-a.priority||a.eventIndex-b.eventIndex);
 const selected:StudyEpisode[]=[];for(const e of episodes)if(selected.length<4&&!selected.some(s=>s.handStart===e.handStart))selected.push(e);
 for(const e of episodes)if(selected.length<4&&!selected.some(s=>s===e||Math.abs(s.eventIndex-e.eventIndex)<4))selected.push(e);
 out.episodes=selected.sort((a,b)=>a.eventIndex-b.eventIndex);progress(out.total,out.total);return out;
}
