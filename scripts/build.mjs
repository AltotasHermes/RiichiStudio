import {build} from 'esbuild';
import {mkdir,cp} from 'node:fs/promises';
await mkdir('dist',{recursive:true});
await Promise.all([
 build({entryPoints:['src/renderer.ts'],outfile:'dist/renderer.js',bundle:true,platform:'browser',target:'chrome130',sourcemap:true}),
 build({entryPoints:['src/review-worker.ts'],outfile:'dist/review-worker.js',bundle:true,platform:'browser',target:'chrome130',sourcemap:true}),
 build({entryPoints:['src/worker.ts'],outfile:'dist/worker.js',bundle:true,platform:'browser',target:'chrome130',sourcemap:true}),
 build({entryPoints:['src/main.ts'],outfile:'dist/main.cjs',bundle:true,platform:'node',target:'node22',external:['electron']}),
 build({entryPoints:['src/preload.ts'],outfile:'dist/preload.cjs',bundle:true,platform:'node',target:'node22',external:['electron']})
]);
await cp('public','dist',{recursive:true});
await cp('LICENSE','dist/LICENSE');
await cp('licenses','dist/licenses',{recursive:true});
await cp('THIRD-PARTY-NOTICES.md','dist/THIRD-PARTY-NOTICES.txt');

await mkdir('dist/mikiri',{recursive:true});
for(const file of ['mikiri_probe.py','mikiri_service.py'])await cp('tools/mikiri/'+file,'dist/mikiri/'+file);
