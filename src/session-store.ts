/** Browser previews use IndexedDB so a full match does not exhaust localStorage. */
function database():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const r=indexedDB.open('riichi-studio-session',1);r.onupgradeneeded=()=>r.result.createObjectStore('session');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function readSessionStore():Promise<string|null>{
 if(window.desktop)return window.desktop.readSession();
 const db=await database();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('session','readonly'),r=tx.objectStore('session').get('current');r.onsuccess=()=>resolve(typeof r.result==='string'?r.result:null);r.onerror=()=>reject(r.error);});}finally{db.close();}
}
export async function writeSessionStore(text:string|null):Promise<boolean>{
 if(window.desktop)return window.desktop.saveSession(text);
 const db=await database();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction('session','readwrite'),store=tx.objectStore('session');if(text===null)store.delete('current');else store.put(text,'current');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});return true;}finally{db.close();}
}
