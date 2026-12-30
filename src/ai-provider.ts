// Decision providers return an authoritative choice, never a newly fabricated reply.
import {decodeMeld,mjaiTile,toMjai} from './mjai-adapter';
import type {MjaiEvent,SourceReplay} from './mjai-adapter';

export type EngineId='kobalab'|'mikiri';
export interface PolicyReply {dapai?:string;hule?:string;fulou?:string;gang?:string;daopai?:string}
export interface PolicyChoice {id:string;kind:'discard'|'riichi'|'chi'|'pon'|'kan'|'ron'|'tsumo'|'pass'|'abort';reply:PolicyReply}
export interface PolicyRequest {replay:SourceReplay;playerId:number;choices:PolicyChoice[]}
export interface PolicyOption {choice:PolicyChoice;probability?:number}
export interface PolicyDecision {
 engine:EngineId;choice:PolicyChoice;options:PolicyOption[];
 disposition:'preferred'|'legal-alternative'|'no-action'|'forced';
}
export interface PolicyProvider {readonly id:EngineId;decide(request:PolicyRequest):Promise<PolicyDecision>}
export interface NativeRow {action_id:number;prob:number; mjai:MjaiEvent}
export interface NativeResult {acted:boolean;chosen_action:number;reply:MjaiEvent|null;top_k:NativeRow[]}
export interface MikiriTransport {evaluate(slot:number,history:MjaiEvent[]):Promise<NativeResult>}

function check(condition:unknown,message:string):asserts condition {if(!condition)throw Error(message);}
function typesEqual(a:unknown,b:unknown):boolean {
 return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&
  JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
}
/** Match actions against the exact choices Majiang Core offered. No substitution of
 * a red tile, tsumogiri, source of meld, or discard selected for riichi. */
export function actionMatches(choice:PolicyChoice,e:MjaiEvent,actor:number,target:number):boolean {
 if(e.actor!==undefined&&e.actor!==actor)return false;
 const r=choice.reply;
 if(choice.kind==='pass')return e.type==='none';
 if(choice.kind==='abort')return e.type==='ryukyoku';
 if(choice.kind==='ron'||choice.kind==='tsumo')
  return e.type==='hora'&&e.actor===actor&&e.target===(choice.kind==='tsumo'?actor:target);
 if(r.dapai){
  const riichi=r.dapai.endsWith('*');
  return e.type===(riichi?'reach_dahai':'dahai')&&e.actor===actor&&
   e.pai===mjaiTile(r.dapai.slice(0,2))&&e.tsumogiri===r.dapai.includes('_');
 }
 if(r.fulou||r.gang){
  const expected=decodeMeld((r.fulou||r.gang)!,actor,!!r.gang);
  return e.type===expected.type&&e.actor===actor&&e.pai===expected.pai&&e.target===expected.target&&
   typesEqual(e.consumed,expected.consumed);
 }
 return false;
}
export function resolveMikiri(result:NativeResult,choices:PolicyChoice[],actor:number,target:number):PolicyDecision {
 check(choices.length>0,'Empty legal choice list');
 check(result&&typeof result.acted==='boolean'&&Array.isArray(result.top_k),'Malformed Mikiri response');
 if(!result.acted){
  const pass=choices.find(c=>c.kind==='pass');
  check(pass,'Mikiri returned no action for a mandatory turn');
  return {engine:'mikiri',choice:pass,options:[],disposition:'no-action'};
 }
 const options:PolicyOption[]=[];
 const ranked=[...result.top_k].sort((a,b)=>b.prob-a.prob);
 check(ranked.length>0,'Mikiri returned no ranked actions');
 let preferred:PolicyChoice|undefined;
 for(const row of ranked){
  check(Number.isInteger(row.action_id)&&Number.isFinite(row.prob)&&row.prob>=0&&row.prob<=1&&row.mjai,'Invalid ranked action');
  const matches=choices.filter(c=>actionMatches(c,row.mjai,actor,target));
  check(matches.length<=1,'Ambiguous legal choice for Mikiri action');
  if(!matches.length)continue;
  const choice=matches[0];
  if(row.action_id===result.chosen_action)preferred=choice;
  if(!options.some(o=>o.choice.id===choice.id))options.push({choice,probability:row.prob});
 }
 const choice=preferred||options[0]?.choice;
 check(choice,'No Mikiri candidate matches the authoritative legal choices: '+JSON.stringify({reply:result.reply,chosen_action:result.chosen_action,ranked:ranked.slice(0,32)}));
 return {engine:'mikiri',choice,options,disposition:preferred?'preferred':'legal-alternative'};
}
export class MikiriProvider implements PolicyProvider {
 readonly id='mikiri' as const;
 private readonly transport:MikiriTransport;
 constructor(transport:MikiriTransport){this.transport=transport;}
 async decide(request:PolicyRequest):Promise<PolicyDecision>{
  const {replay,playerId,choices}=request;
  check(choices.length>0,'Empty legal choice list');
  if(choices.length===1)return {engine:this.id,choice:choices[0],options:[],disposition:'forced'};
  const history=toMjai(replay,playerId);
  const actor=Number(history[0].id);
  const last=history.at(-1);
  check(last&&typeof last.actor==='number','No actor in current decision event');
  const result=await this.transport.evaluate(playerId,history);
  return resolveMikiri(result,choices,actor,last.actor);
 }
}
export class KobalabProvider implements PolicyProvider {
 readonly id='kobalab' as const;
 private readonly select:(r:PolicyRequest)=>PolicyChoice|undefined|Promise<PolicyChoice|undefined>;
 constructor(select:(r:PolicyRequest)=>PolicyChoice|undefined|Promise<PolicyChoice|undefined>){this.select=select;}
 async decide(request:PolicyRequest):Promise<PolicyDecision>{
  const selected=await this.select(request);
  const choice=request.choices.find(c=>c.id===selected?.id);
  check(choice,'Kobalab returned no offered choice');
  return {engine:this.id,choice,options:[],disposition:'preferred'};
 }
}
// Use the authoritative Game methods exactly at the callback boundary. A hand
// belonging to a different player is never inspected to construct alternatives.
export function legalChoices(game:any,wind:number,event:Record<string,any>):PolicyChoice[]{
 const choices:PolicyChoice[]=[];
 const add=(kind:PolicyChoice['kind'],reply:PolicyReply)=>choices.push({id:String(choices.length),kind,reply});
 const own=event.zimo?.l===wind||event.gangzimo?.l===wind;
 if(own){
  if(game.allow_hule())add('tsumo',{hule:'-'});
  if(game.allow_pingju())add('abort',{daopai:'-'});
  for(const m of game.get_gang_mianzi()||[])add('kan',{gang:m});
  for(const p of game.get_dapai()||[])add('discard',{dapai:p});
  for(const p of game.allow_lizhi()||[])add('riichi',{dapai:p+'*'});
 }else if(event.fulou?.l===wind&&!/^[mpsz]\d{4}/.test(event.fulou.m)){
  for(const p of game.get_dapai()||[])add('discard',{dapai:p});
 }else if(event.dapai&&event.dapai.l!==wind){
  if(game.allow_hule(wind))add('ron',{hule:'-'});
  for(const m of game.get_peng_mianzi(wind)||[])add('pon',{fulou:m});
  for(const m of game.get_gang_mianzi(wind)||[])add('kan',{fulou:m});
  for(const m of game.get_chi_mianzi(wind)||[])add('chi',{fulou:m});
  add('pass',{});
 }else if(event.gang&&event.gang.l!==wind&&!/^[mpsz]\d{4}$/.test(event.gang.m)){
  if(game.allow_hule(wind))add('ron',{hule:'-'});
  add('pass',{});
 }
 return choices;
}
