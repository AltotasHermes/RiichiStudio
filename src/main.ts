import {AtomicStore} from './atomic-store';
import {t,Locale} from './i18n';
import {app,BrowserWindow,ipcMain,dialog,screen} from 'electron';
import path from 'node:path';
import {writeFile,readFile,stat} from 'node:fs/promises';
let win:BrowserWindow;let replayStore:AtomicStore,sessionStore:AtomicStore,closing=false,allowClose=false,closeTimer:ReturnType<typeof setTimeout>|undefined;
async function finishClose(){if(allowClose)return;clearTimeout(closeTimer);await Promise.all([replayStore?.flush(),sessionStore?.flush()]);allowClose=true;win.close();}
app.setAppUserModelId('studio.riichi.desktop');
const gotLock=app.requestSingleInstanceLock();
if(!gotLock) app.quit();
else {
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
 app.whenReady().then(()=>{
  replayStore=new AtomicStore(path.join(app.getPath('userData'),'recovery.riichi.json'));sessionStore=new AtomicStore(path.join(app.getPath('userData'),'session.riichi.json'));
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
ipcMain.handle('autosave',async(_e,text:unknown)=>{if(!validText(text))return false;await replayStore.write(text);return true;});
ipcMain.handle('recovery',()=>replayStore.read());
ipcMain.handle('save-session',async(_e,text:unknown)=>{if(text!==null&&!validText(text))return false;await sessionStore.write(text as string|null);return true;});
ipcMain.handle('read-session',()=>sessionStore.read());
ipcMain.handle('close-ready',async(_e,saved:unknown)=>{if(saved===false){clearTimeout(closeTimer);closing=false;return;}await finishClose();});
