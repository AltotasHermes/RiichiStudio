import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {verifyRuntime} from './verify-runtime.mjs';
import {policy,transport,adapter} from '../tools/mikiri/load-ts.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
if(process.platform!=='win32'||process.arch!=='x64')throw Error('Native Mikiri smoke test requires Windows x64.');
const runtime=path.join(root,'mikiri-runtime');
await verifyRuntime(runtime);
const replay=JSON.parse(await readFile(path.join(root,'examples','sample-match.riichi.json'),'utf8'));
const t=new transport.LocalMikiriTransport(path.join(runtime,'resources','python','python.exe'),path.join(root,'tools','mikiri','mikiri_service.py'),runtime);
try{
 await t.reset();
 const provider=new policy.MikiriProvider(t);
 let checked=0;
 for(const d of replay.decisions.slice(0,8)){
  const result=await provider.decide({playerId:0,choices:d.legalChoices,replay:{...replay,events:replay.events.slice(0,d.eventIndex+1)}});
  if(!d.legalChoices.some(c=>c.id===result.choice.id))throw Error('Native output not legal');
  checked++;console.log('Decision '+d.id+': '+result.choice.label+' ('+result.disposition+')');
 }
 // Exercise real native session creation under each supported opponent profile.
 await t.reset(['A','B','C']);
 for(const id of [1,2,3]){
  const history=adapter.toMjai(replay,id);
  const own=history[0].id,index=history.findIndex(e=>e.type==='tsumo'&&e.actor===own);
  if(index<0)throw Error('Missing own draw for smoke test');
  const result=await t.evaluate(id,history.slice(0,index+1));
  if(!result?.acted||!Array.isArray(result.top_k)||!result.top_k.length||!result.reply)throw Error('No action returned for opponent profile '+['A','B','C'][id-1]);
  if(result.reply.actor!==undefined&&result.reply.actor!==own)throw Error('Unexpected native actor');
  console.log('Opponent slot '+id+' profile '+['A','B','C'][id-1]+': '+result.reply.type);
 }
 console.log('PASS: bundled native runtime, '+checked+' advisor decisions plus three profile sessions.');
}finally{t.close();}
