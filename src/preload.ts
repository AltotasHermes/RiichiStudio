import {contextBridge,ipcRenderer} from 'electron';
contextBridge.exposeInMainWorld('desktop',{
 save:(text:string,kind:string,language:string)=>ipcRenderer.invoke('save-replay',text,kind,language),
 open:(language:string)=>ipcRenderer.invoke('open-replay',language),autosave:(text:string)=>ipcRenderer.invoke('autosave',text),recovery:()=>ipcRenderer.invoke('recovery'),
 saveSession:(text:string|null)=>ipcRenderer.invoke('save-session',text),readSession:()=>ipcRenderer.invoke('read-session'),
 onPrepareClose:(handler:()=>void)=>ipcRenderer.on('prepare-close',()=>handler()),closeReady:(saved=true)=>ipcRenderer.invoke('close-ready',saved)
});
