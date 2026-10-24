import {mkdir,open,rename,readFile,unlink} from 'node:fs/promises';
import path from 'node:path';
/** Serialize writes and install a fully synced temporary file with one rename. */
export class AtomicStore {
 private queue:Promise<void>=Promise.resolve();
 constructor(private file:string){}
 write(text:string|null):Promise<void>{
  const run=this.queue.catch(()=>{}).then(async()=>{
   if(text===null){try{await unlink(this.file);}catch(e:any){if(e.code!=='ENOENT')throw e;}return;}
   await mkdir(path.dirname(this.file),{recursive:true});const temporary=this.file+'.tmp';const handle=await open(temporary,'w');
   try{await handle.writeFile(text,'utf8');await handle.sync();}finally{await handle.close();}
   await rename(temporary,this.file);
  });this.queue=run;return run;
 }
 async read(){await this.queue.catch(()=>{});try{return await readFile(this.file,'utf8');}catch(e:any){if(e.code==='ENOENT')return null;throw e;}}
 async flush(){await this.queue.catch(()=>{});}
}
