import {contextBridge,ipcRenderer} from 'electron';
contextBridge.exposeInMainWorld('desktop',{
 mikiriOpen:(token:string,profiles?:unknown)=>ipcRenderer.invoke('mikiri-open',token,profiles),
 mikiriEvaluate:(token:string,slot:number,history:unknown[])=>ipcRenderer.invoke('mikiri-evaluate',token,slot,history),
 mikiriClose:(token:string)=>ipcRenderer.invoke('mikiri-close',token),
 mikiriReviewOpen:(token:string)=>ipcRenderer.invoke('mikiri-review-open',token),
 mikiriReviewEvaluate:(token:string,history:unknown[])=>ipcRenderer.invoke('mikiri-review-evaluate',token,history),
 mikiriReviewClose:(token:string)=>ipcRenderer.invoke('mikiri-review-close',token),
 save:(text:string,kind:string,language:string)=>ipcRenderer.invoke('save-replay',text,kind,language),
 open:(language:string)=>ipcRenderer.invoke('open-replay',language),autosave:(text:string)=>ipcRenderer.invoke('autosave',text),recovery:()=>ipcRenderer.invoke('recovery'),readStatistics:()=>ipcRenderer.invoke('read-statistics'),retryStatistics:(text:string)=>ipcRenderer.invoke('retry-statistics',text),
 saveSession:(text:string|null)=>ipcRenderer.invoke('save-session',text),readSession:()=>ipcRenderer.invoke('read-session'),
 onPrepareClose:(handler:()=>void)=>ipcRenderer.on('prepare-close',()=>handler()),closeReady:(saved=true)=>ipcRenderer.invoke('close-ready',saved)
});
