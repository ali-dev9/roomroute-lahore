import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:net';
// Detect an existing dev session before rotating its private image-helper token.
for(const port of [8787,8790,...(process.argv.includes('--api-only')?[]:[5173])]){
 await new Promise((resolve,reject)=>{const probe=createServer();probe.once('error',()=>reject(Error(`Port ${port} is already in use. Existing development services were left unchanged.`)));probe.listen(port,'127.0.0.1',()=>probe.close(resolve));});
}
// This file is never bundled into a Worker. Only this launcher enables the test identity.
const children=[];
const token=randomBytes(32).toString('hex');
const varsPath='.dev.vars.local';
const existing=existsSync(varsPath)?readFileSync(varsPath,'utf8'):'';
writeFileSync(varsPath,existing.split(/\r?\n/).filter(l=>!l.startsWith('LOCAL_IMAGE_TOKEN=')).join('\n')+'\nLOCAL_IMAGE_TOKEN='+token+'\n');
const imageProcess=spawn('python',[resolve('scripts/images.py')],{stdio:'inherit',env:{...process.env,ROOMROUTE_IMAGE_TOKEN:token}});children.push(imageProcess);
const commands=[['node_modules/wrangler/bin/wrangler.js',['dev','--env','local','--local','--ip','127.0.0.1','--port','8787','--persist-to','.local/state','--define','__LOCAL_DEV__:true']],...(process.argv.includes('--api-only')?[]:[['node_modules/vite/bin/vite.js',['--host','127.0.0.1']]])];
for(const [file,args] of commands){const c=spawn(process.execPath,[resolve(file),...args],{stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:resolve('.local/logs'),XDG_CONFIG_HOME:resolve('.local/config')}});children.push(c);c.on('exit',code=>{if(code)for(const other of children)other.kill();});}
function stop(){for(const c of children)c.kill();process.exit();}process.on('SIGINT',stop);process.on('SIGTERM',stop);
