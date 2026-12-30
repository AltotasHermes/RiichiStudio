import {analyzeMatch} from './match-review';
import {validateReplay} from './model';
import {MikiriProvider} from './ai-provider';
import type {NativeResult} from './ai-provider';
import type {MjaiEvent} from './mjai-adapter';
let started=false,id=0;
const pending=new Map<number,{resolve:(r:NativeResult)=>void;reject:(e:Error)=>void}>();
const provider=new MikiriProvider({evaluate(slot:number,history:MjaiEvent[]){
 const request=++id;
 return new Promise<NativeResult>((resolve,reject)=>{pending.set(request,{resolve,reject});postMessage({type:'mikiri-request',id:request,slot,history});});
}});
self.onmessage=async({data})=>{
 if(data.type==='mikiri-response'){
  const p=pending.get(data.id);if(p){pending.delete(data.id);if(data.ok)p.resolve(data.result);else p.reject(Error(data.error||'Mikiri request failed'));}
  return;
 }
 if(started)return;started=true;
 try{
  const r=validateReplay(data.replay);if(r.status!=='complete')throw Error('Match study is available after the match is complete.');
  const study=await analyzeMatch(r,(done,total)=>postMessage({type:'progress',done,total}),undefined,data.engine==='mikiri'?provider:undefined);
  postMessage({type:'study',study});
 }catch(e){postMessage({type:'error',message:e instanceof Error?e.message:String(e)});}
};
