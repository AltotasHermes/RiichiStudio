import {requireMikiriProfiles} from './mikiri-profiles';
import type {MikiriProfiles} from './mikiri-profiles';
// One native transport per live match. Tokens prevent stale IPC requests from
// a terminated worker from reaching a newly started match.
import type {MjaiEvent} from './mjai-adapter';
import type {NativeResult,MikiriTransport} from './ai-provider';
export interface MatchTransport extends MikiriTransport {reset(profiles?:MikiriProfiles):Promise<void>;close():void}
export class MikiriMatchBroker {
 private active:{token:string;transport:MatchTransport}|undefined;
 private readonly create:()=>MatchTransport;
 constructor(create:()=>MatchTransport){this.create=create;}
 async open(token:string,profiles?:unknown):Promise<void>{
  if(!/^[0-9a-f-]{36}$/i.test(token))throw Error('Invalid Mikiri match token');
  const selected=requireMikiriProfiles(profiles);
  this.close();
  const transport=this.create(),match={token,transport};
  this.active=match;
  try{
   await transport.reset(selected);
   if(this.active!==match)throw Error('Mikiri match superseded');
  }catch(error){if(this.active===match)this.close(token);throw error;}
 }
 async evaluate(token:string,slot:number,history:MjaiEvent[]):Promise<NativeResult>{
  const match=this.active;
  if(!match||match.token!==token)throw Error('Mikiri match is no longer active');
  if(!Number.isInteger(slot)||slot<0||slot>3||!Array.isArray(history)||!history.length||history.length>20000)throw Error('Invalid Mikiri request');
  const result=await match.transport.evaluate(slot,history);
  if(this.active!==match)throw Error('Mikiri match superseded');
  return result;
 }
 close(token?:string):void{
  const match=this.active;
  if(match&&(token===undefined||token===match.token)){this.active=undefined;match.transport.close();}
 }
}
