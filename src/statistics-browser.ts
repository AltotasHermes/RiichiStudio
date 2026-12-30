import {matchStatistics,isMatchStatistics} from './statistics';
import type {MatchStatistics} from './statistics';
import type {Replay} from './model';
function database():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{
 const request=indexedDB.open('riichi-studio-statistics',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('matches',{keyPath:'id'});
 request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
});}
export async function recordBrowserStatistics(replay:Replay):Promise<void>{
 if(replay.status!=='complete'||!replay.matchId)return;
 const record=matchStatistics(replay);if(!record)throw Error('Invalid completed match for statistics');
 const db=await database();try{await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('matches','readwrite'),store=tx.objectStore('matches'),get=store.get(record.id);
  get.onsuccess=()=>{if(get.result===undefined)store.add(record);};
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
 });}finally{db.close();}
}
export async function readBrowserStatistics():Promise<MatchStatistics[]>{
 const db=await database();try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('matches','readonly'),request=tx.objectStore('matches').getAll();
  request.onsuccess=()=>{if(!request.result.every(isMatchStatistics))reject(Error('Invalid statistics file'));else resolve(request.result);};
  request.onerror=()=>reject(request.error);tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}
