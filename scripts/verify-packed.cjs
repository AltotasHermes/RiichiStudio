// Electron Builder hook: check the real staged Windows resources, before the
// portable executable is produced. No external Viewer or Python is needed.
const path=require('node:path');
const fs=require('node:fs');
module.exports=async function(context){
 if(context.electronPlatformName!=='win32')return;
 const root=path.join(context.appOutDir,'resources');
 const {verifyRuntime}=await import('./verify-runtime.mjs');
 console.log('Packaged Mikiri runtime:',await verifyRuntime(path.join(root,'mikiri-runtime')));
 for(const file of ['mikiri_service.py','mikiri_probe.py']){
  if(!fs.existsSync(path.join(root,'app.asar.unpacked','dist','mikiri',file)))throw Error('Bridge is not unpacked: '+file);
 }
};
