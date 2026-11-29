import {build} from 'esbuild';
import {mkdirSync} from 'node:fs';
mkdirSync('.local/compiled',{recursive:true});
for(const local of [false,true])await build({entryPoints:['worker/index.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',conditions:['workerd'],define:{__LOCAL_DEV__:String(local)},outfile:'.local/compiled/worker-'+(local?'local':'production')+'.mjs',minify:false});
await build({entryPoints:['worker/security.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',define:{__LOCAL_DEV__:'true'},outfile:'.local/compiled/security-test.mjs'});
await build({entryPoints:['worker/routes.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',define:{__LOCAL_DEV__:'false'},outfile:'.local/compiled/routes-test.mjs'});
await build({entryPoints:['worker/images.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',define:{__LOCAL_DEV__:'false'},outfile:'.local/compiled/images-test.mjs'});
await build({entryPoints:['src/Results.tsx'],bundle:true,format:'esm',platform:'node',target:'es2022',packages:'external',jsx:'automatic',outfile:'.local/compiled/ui-escape-test.mjs'});
console.log('Compiled local and production Worker modules; no deployment performed.');
