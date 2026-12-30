import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,readdir,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const project=fileURLToPath(new URL('../',import.meta.url));
export const fixed={
 'resources/app/models/riichi-4p-2612.safetensors':'00c647edef44bccef45b5df36ee5f2181fc6070bd26253968461dcb3892bae04',
 'resources/app/mikiri/libmikiri_c.dll':'05fbaa7621ad20c2f4413835cef278db6d99e83e970a221d30c8d3fa6fce783e'
};
async function digest(file){const h=createHash('sha256');for await(const b of createReadStream(file))h.update(b);return h.digest('hex');}
async function entries(dir,prefix=''){
 const result=[];
 for(const item of await readdir(dir,{withFileTypes:true})){
  const rel=prefix+item.name;if(item.isSymbolicLink())throw Error('Unexpected symlink: '+rel);
  if(item.isDirectory())result.push(...await entries(path.join(dir,item.name),rel+'/'));else if(item.isFile())result.push(rel);else throw Error('Unsupported runtime entry: '+rel);
 }
 return result;
}
export async function verifyRuntime(root=path.join(project,'mikiri-runtime')){
 const manifest=JSON.parse(await readFile(path.join(root,'manifest.json'),'utf8'));
 if(manifest.version!==1||manifest.model!=='riichi-4p-2612'||manifest.sourceSha256!=='886ed12a72eabcb8a0c59238dd9e8884508191941fac6dc86f085f1c67aa4199')throw Error('Unknown Mikiri runtime manifest');
 for(const [rel,hash] of Object.entries(fixed))if(manifest.files[rel]?.sha256!==hash)throw Error('Incorrect pinned Mikiri asset: '+rel);
 const required=['resources/python/python.exe','resources/python/python312.dll','resources/python/LICENSE.txt','resources/python/Lib/encodings/__init__.py','resources/python/DLLs/_ctypes.pyd','resources/python/DLLs/_hashlib.pyd','resources/app/mikiri/mikiri.json','resources/Licenses/Miai.txt','resources/Licenses/Mikiri-MIT.txt','resources/Licenses/MODEL-LICENSE.txt'];
 for(const rel of required)if(!manifest.files[rel])throw Error('Missing required runtime entry: '+rel);
 const actual=(await entries(root)).filter(f=>f!=='manifest.json').sort(),expected=Object.keys(manifest.files).sort();
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Runtime file inventory differs from manifest');
 let bytes=0;
 for(const rel of actual){
  if(rel.includes('..')||rel.includes('\\')||rel.includes(':')||rel.includes('/site-packages/')||rel.includes('/__pycache__/'))throw Error('Unexpected runtime path: '+rel);
  const target=path.join(root,...rel.split('/')),meta=manifest.files[rel];
  const info=await stat(target);if(info.size!==meta.size||await digest(target)!==meta.sha256)throw Error('Runtime integrity check failed: '+rel);
  bytes+=info.size;
 }
 for(const rel of ['resources/python/python.exe','resources/app/mikiri/libmikiri_c.dll']){
  const b=await readFile(path.join(root,...rel.split('/'))),pe=b.readUInt32LE(0x3c);
  if(b.toString('ascii',0,2)!=='MZ'||b.readUInt32LE(pe)!==0x4550||b.readUInt16LE(pe+4)!==0x8664)throw Error('Runtime is not Windows x64: '+rel);
 }
 const cfg=JSON.parse(await readFile(path.join(root,'resources/app/mikiri/mikiri.json'),'utf8'));
 for(const [profile,weights] of Object.entries({A:[9,3,3,1],B:[6,6,6,1],C:[3,3,9,1]}))if(JSON.stringify(cfg['4']?.[profile])!==JSON.stringify(weights))throw Error('Unexpected Mikiri '+profile+' profile');
 return {files:actual.length,bytes,model:manifest.model};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{console.log('Mikiri runtime verified:',await verifyRuntime(process.argv[2]&&path.resolve(process.argv[2])));}catch(e){console.error(e.message);process.exitCode=1;}
}
