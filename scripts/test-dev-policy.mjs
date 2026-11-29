import {spawn} from 'node:child_process';import {resolve} from 'node:path';import {mkdirSync,writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
mkdirSync('.local',{recursive:true});writeFileSync('.local/private-probe','This synthetic probe must never be served.');
const child=spawn(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','5174','--strictPort'],{stdio:'pipe'});let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
try{
 let ready=false;for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:5174/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,150));}assert.ok(ready,output);
 for(const path of ['/.local/private-probe','/database/roomroute-lahore.sqlite','/.dev.vars.example','/worker/security.ts','/ui/01-home.png']){const r=await fetch('http://127.0.0.1:5174'+path);assert.equal(r.status,403,path);console.log('PASS private dev path denied:',path);}
 assert.equal((await fetch('http://127.0.0.1:5174/src/main.tsx')).status,200);console.log('PASS normal frontend source still serves.');
 writeFileSync('verification/dev-server-results.json',JSON.stringify({date:new Date().toISOString(),result:'passed',privatePathsDenied:5,frontendSourceStatus:200},null,2));
}finally{child.kill();}
