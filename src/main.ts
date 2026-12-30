import {AtomicStore} from './atomic-store';
import {StatisticsStore} from './statistics-store';
import {matchStatistics} from './statistics';
import {LocalMikiriTransport} from './mikiri-transport';
import {MikiriMatchBroker} from './mikiri-match';
import {resolveMikiriRuntime} from './mikiri-runtime';
import {t,Locale} from './i18n';
import {app,BrowserWindow,ipcMain,dialog,screen} from 'electron';
import type {IpcMainInvokeEvent} from 'electron';
import path from 'node:path';
import {writeFile,readFile,stat} from 'node:fs/promises';
let win:BrowserWindow;let replayStore:AtomicStore,sessionStore:AtomicStore,statisticsStore:StatisticsStore,closing=false,allowClose=false,closeTimer:ReturnType<typeof setTimeout>|undefined;
let statisticsRecovery:Promise<void>=Promise.resolve();
const createMikiri=()=>{
 const {runtime,python,script}=resolveMikiriRuntime({packaged:app.isPackaged,resourcesPath:process.resourcesPath,distPath:__dirname,viewerOverride:process.env.RIICHI_MIKIRI_VIEWER});
 return new LocalMikiriTransport(python,script,runtime);
};
const mikiri=new MikiriMatchBroker(createMikiri),reviewMikiri=new MikiriMatchBroker(createMikiri);
function trustedMikiriSender(event:IpcMainInvokeEvent){if(!win||event.sender!==win.webContents||!event.senderFrame||event.senderFrame.routingId!==win.webContents.mainFrame.routingId||event.senderFrame.processId!==win.webContents.mainFrame.processId)throw Error('Invalid Mikiri IPC sender');}
ipcMain.handle('mikiri-open',async(e,token:unknown,profiles:unknown)=>{trustedMikiriSender(e);if(typeof token!=='string')throw Error('Invalid Mikiri token');await mikiri.open(token,profiles);});
ipcMain.handle('mikiri-evaluate',async(e,token:unknown,slot:unknown,history:unknown)=>{trustedMikiriSender(e);if(typeof token!=='string'||typeof slot!=='number'||!Array.isArray(history))throw Error('Invalid Mikiri request');return mikiri.evaluate(token,slot,history);});
ipcMain.handle('mikiri-close',(e,token:unknown)=>{trustedMikiriSender(e);if(typeof token==='string')mikiri.close(token);});
ipcMain.handle('mikiri-review-open',async(e,token:unknown)=>{trustedMikiriSender(e);if(typeof token!=='string')throw Error('Invalid Mikiri token');await reviewMikiri.open(token);});
ipcMain.handle('mikiri-review-evaluate',async(e,token:unknown,history:unknown)=>{trustedMikiriSender(e);if(typeof token!=='string'||!Array.isArray(history))throw Error('Invalid Mikiri review request');return reviewMikiri.evaluate(token,0,history);});
ipcMain.handle('mikiri-review-close',(e,token:unknown)=>{trustedMikiriSender(e);if(typeof token==='string')reviewMikiri.close(token);});
app.on('before-quit',()=>{mikiri.close();reviewMikiri.close();});
async function finishClose(){if(allowClose)return;clearTimeout(closeTimer);await statisticsRecovery.catch(()=>{});await Promise.all([replayStore?.flush(),sessionStore?.flush(),statisticsStore?.flush()]);mikiri.close();reviewMikiri.close();allowClose=true;win.close();}
app.setAppUserModelId('studio.riichi.desktop');
const gotLock=app.requestSingleInstanceLock();
if(!gotLock) app.quit();
else {
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
 app.whenReady().then(()=>{
  replayStore=new AtomicStore(path.join(app.getPath('userData'),'recovery.riichi.json'));sessionStore=new AtomicStore(path.join(app.getPath('userData'),'session.riichi.json'));statisticsStore=new StatisticsStore(path.join(app.getPath('userData'),'statistics.riichi.json'));
  statisticsRecovery=repairStatistics();void statisticsRecovery.catch(()=>{});
  const bounds=screen.getPrimaryDisplay().workAreaSize;
  win=new BrowserWindow({width:Math.min(1440,bounds.width),height:Math.min(940,bounds.height),minWidth:900,minHeight:640,
   backgroundColor:'#f4f2ed',title:'Riichi Studio',icon:path.join(__dirname,'app-icon.png'),autoHideMenuBar:true,
   webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  win.on('close',event=>{if(allowClose)return;event.preventDefault();if(closing)return;closing=true;win.webContents.send('prepare-close');closeTimer=setTimeout(()=>{void finishClose();},8000);});
  win.loadFile(path.join(__dirname,'index.html'));
 });
 app.on('window-all-closed',()=>app.quit());
}
function validText(x:unknown):x is string{return typeof x==='string'&&Buffer.byteLength(x,'utf8')<=30*1024*1024;}
ipcMain.handle('save-replay',async(_event,text:unknown,kind:unknown,language:unknown)=>{
 const lang:Locale=language==='ru'?'ru':'en';
 if(!validText(text))throw Error(t('Replay exceeds the 30 MB limit.',lang));
 const markdown=kind==='md';
 const r=await dialog.showSaveDialog(win,{title:t('Save replay',lang),buttonLabel:t('Save',lang),defaultPath:'Riichi-'+new Date().toISOString().replace(/[.:]/g,'-')+(markdown?'.md':'.riichi.json'),filters:[{name:markdown?t('Analysis document',lang):t('Riichi replay',lang),extensions:[markdown?'md':'json']}]});
 if(r.canceled||!r.filePath)return false;await writeFile(r.filePath,text,'utf8');return true;
});
ipcMain.handle('open-replay',async(_event,language:unknown)=>{
 const lang:Locale=language==='ru'?'ru':'en';
 const r=await dialog.showOpenDialog(win,{title:t('Open replay',lang),buttonLabel:t('Open',lang),properties:['openFile'],filters:[{name:t('Riichi replay',lang),extensions:['json']}]});
 if(r.canceled)return null;const p=r.filePaths[0];if((await stat(p)).size>30*1024*1024)throw Error(t('Replay exceeds the 30 MB limit.',lang));return readFile(p,'utf8');
});
// The recovery file is written first so a crash between writes can be repaired.
async function recordCompleted(text:string){const replay=JSON.parse(text);if(replay.status!=='complete'||!replay.matchId)return;const record=matchStatistics(replay);if(!record)throw Error('Invalid completed match for statistics');await statisticsStore.record(record);}
async function repairStatistics(){const text=await replayStore.read();if(!text)return;let r;try{r=JSON.parse(text);}catch{return;}if(r?.status==='complete'&&r.matchId)await recordCompleted(text);}
ipcMain.handle('autosave',async(e,text:unknown)=>{trustedMikiriSender(e);if(!validText(text))return false;await statisticsRecovery.catch(()=>{});await replayStore.write(text);await recordCompleted(text);return true;});
ipcMain.handle('retry-statistics',async(e,text:unknown)=>{trustedMikiriSender(e);if(!validText(text))return false;await recordCompleted(text);return true;});
ipcMain.handle('read-statistics',async(e)=>{trustedMikiriSender(e);await statisticsRecovery.catch(()=>{});await repairStatistics();return statisticsStore.read();});
ipcMain.handle('recovery',()=>replayStore.read());
ipcMain.handle('save-session',async(_e,text:unknown)=>{if(text!==null&&!validText(text))return false;await sessionStore.write(text as string|null);return true;});
ipcMain.handle('read-session',()=>sessionStore.read());
ipcMain.handle('close-ready',async(_e,saved:unknown)=>{if(saved===false){clearTimeout(closeTimer);closing=false;return;}await finishClose();});
