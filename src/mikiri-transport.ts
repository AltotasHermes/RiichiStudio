import type {MikiriProfiles} from './mikiri-profiles';
// Node/Electron-main-only transport. The renderer never opens a native library.
import {spawn} from 'node:child_process';
import type {ChildProcessWithoutNullStreams} from 'node:child_process';
import {createInterface} from 'node:readline';
import type {MjaiEvent} from './mjai-adapter';
import type {NativeResult,MikiriTransport} from './ai-provider';

export class LocalMikiriTransport implements MikiriTransport {
 private child:ChildProcessWithoutNullStreams;
 private readonly ready:Promise<void>;
 private sequence=0;
 private broken:Error|undefined;
 private pending=new Map<number,{resolve:(x:any)=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
 private stderr='';
 private readonly timeoutMs:number;
 constructor(python:string,script:string,viewer:string,timeoutMs=120000){
  this.timeoutMs=timeoutMs;
  this.child=spawn(python,['-E','-s','-S','-B','-X','faulthandler',script,'--viewer',viewer],{windowsHide:true,stdio:'pipe'});
  this.child.stderr.on('data',d=>{this.stderr=(this.stderr+String(d)).slice(-16384);});
  this.child.stdin.on('error',e=>this.fail(e));
  this.ready=new Promise((resolve,reject)=>{
   let initialized=false;
   const timer=setTimeout(()=>{const e=Error('Mikiri initialization timed out');reject(e);this.fail(e);},timeoutMs);
   const finishError=(e:Error)=>{clearTimeout(timer);if(!initialized)reject(e);this.fail(e);};
   this.child.on('error',finishError);
   this.child.on('exit',(code,signal)=>finishError(Error('Mikiri exited: '+code+' '+signal+' '+this.stderr)));
   const lines=createInterface({input:this.child.stdout});
   lines.on('line',line=>{
    try{
     const msg=JSON.parse(line);
     if(msg.type==='fatal')throw Error(msg.error||'Mikiri fatal error');
     if(!initialized){
      if(msg.type!=='ready'||msg.protocol!==1||msg.model_sha256!=='00c647edef44bccef45b5df36ee5f2181fc6070bd26253968461dcb3892bae04')throw Error('Unexpected Mikiri handshake');
      initialized=true;clearTimeout(timer);resolve();return;
     }
     const request=this.pending.get(msg.id);
     if(!request)throw Error('Unexpected Mikiri response ID');
     clearTimeout(request.timer);this.pending.delete(msg.id);
     if(msg.ok===true)request.resolve(msg.result);
     else request.reject(Error(msg.error||'Mikiri request failed'));
    }catch(e){finishError(e instanceof Error?e:Error(String(e)));}
   });
  });
 }
 private fail(error:Error){
  if(this.broken)return;
  this.broken=error;
  for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(error);}
  this.pending.clear();
  if(!this.child.killed)this.child.kill();
 }
 private async request(op:string,args:Record<string,unknown>):Promise<any>{
  await this.ready;if(this.broken)throw this.broken;
  const id=++this.sequence;
  const text=JSON.stringify({id,op,...args})+'\n';
  if(Buffer.byteLength(text)>4*1024*1024)throw Error('Mikiri request too large');
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>this.fail(Error('Mikiri inference timed out')),this.timeoutMs);
   this.pending.set(id,{resolve,reject,timer});
   this.child.stdin.write(text,'utf8',e=>{if(e)this.fail(e);});
  });
 }
 async evaluate(slot:number,history:MjaiEvent[]):Promise<NativeResult>{return this.request('evaluate',{slot,history});}
 async reset(profiles?:MikiriProfiles):Promise<void>{const result=await this.request('reset',profiles===undefined?{}:{profiles});if(profiles!==undefined&&JSON.stringify(result?.profiles)!==JSON.stringify(['B',...profiles]))throw Error('Mikiri opponent profile configuration was not accepted.');}
 close():void{this.fail(Error('Mikiri transport closed'));}
}
