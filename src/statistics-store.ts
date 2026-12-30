import {AtomicStore} from './atomic-store';
import {addStatistics,parseStatistics} from './statistics';
import type {MatchStatistics} from './statistics';
/** Serialize the entire read-modify-write transaction, not just file writes. */
export class StatisticsStore {
 private queue:Promise<unknown>=Promise.resolve();
 private readonly storage:AtomicStore;
 constructor(file:string){this.storage=new AtomicStore(file);}
 record(record:MatchStatistics):Promise<void>{
  const operation=this.queue.catch(()=>{}).then(async()=>{
   const before=parseStatistics(await this.storage.read()),after=addStatistics(before,record);
   if(after!==before)await this.storage.write(JSON.stringify({version:1,matches:after}));
  });
  this.queue=operation;return operation;
 }
 async read(){await this.queue.catch(()=>{});return parseStatistics(await this.storage.read());}
 async flush(){await this.queue.catch(()=>{});await this.storage.flush();}
}
