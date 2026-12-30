import path from 'node:path';
import {existsSync} from 'node:fs';

/** Packaged builds use only their own resources. A developer can still use the
 * Stage D path override when the local runtime has not been prepared. */
export function resolveMikiriRuntime(input:{packaged:boolean;resourcesPath:string;distPath:string;viewerOverride?:string},exists:(p:string)=>boolean=existsSync){
 const bridgeRoot=input.packaged?path.join(input.resourcesPath,'app.asar.unpacked','dist'):input.distPath;
 const bundled=input.packaged?path.join(input.resourcesPath,'mikiri-runtime'):path.resolve(input.distPath,'..','mikiri-runtime');
 const runtime=!input.packaged&&!exists(bundled)&&input.viewerOverride?path.resolve(input.viewerOverride):bundled;
 const python=path.join(runtime,'resources','python','python.exe');
 const script=path.join(bridgeRoot,'mikiri','mikiri_service.py');
 const required=[python,script,path.join(runtime,'resources','app','mikiri','libmikiri_c.dll'),path.join(runtime,'resources','app','mikiri','mikiri.json'),path.join(runtime,'resources','app','models','riichi-4p-2612.safetensors')];
 if(required.some(p=>!exists(p)))throw Error('Mikiri runtime is missing or incomplete. Rebuild or extract Riichi Studio again.');
 return {runtime,python,script};
}
