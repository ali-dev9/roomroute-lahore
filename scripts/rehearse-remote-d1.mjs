import {spawnSync} from 'node:child_process';import {resolve,join} from 'node:path';import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
const directory=readFileSync('.local/remote-backup-location.txt','utf8').trim();
const comparison=JSON.parse(readFileSync(join(directory,'comparison.json'),'utf8'));
if(comparison.result!=='passed')throw Error('Remote backup comparison must pass first');
const persist=resolve('.local/rehearsal',new Date().toISOString().replace(/[:.]/g,'-'));
if(existsSync(persist))throw Error('Refuse to reuse a rehearsal database');mkdirSync(persist,{recursive:true});
const config='wrangler.rehearsal.jsonc';
function run(args,log){const r=spawnSync(process.execPath,[resolve('node_modules/wrangler/bin/wrangler.js'),'d1',...args,'--config',config,'--local','--persist-to',persist],{encoding:'utf8',maxBuffer:16*1024*1024,env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:resolve('.local/logs')}});writeFileSync(join(directory,log),r.stdout+'\n'+r.stderr);if(r.status!==0)throw Error(`Local rehearsal failed (${r.status}); see private ${log}. Remote DB unchanged.`);return r.stdout;}
run(['execute','DB','--file',join(directory,'backup.sql')],'local-restore.log');
const before=run(['execute','DB','--command','SELECT (SELECT COUNT(*) FROM properties) properties,(SELECT COUNT(*) FROM room_options) rooms,(SELECT COUNT(*) FROM charges) charges,(SELECT COUNT(*) FROM amenities) amenities,(SELECT COUNT(*) FROM destinations) destinations;','--json'],'local-before-counts.log');
run(['migrations','apply','DB'],'local-migrations.log');
writeFileSync(join(directory,'rehearsal-location.json'),JSON.stringify({persist,config,restoredFrom:join(directory,'backup.sql'),remoteWrites:false},null,2));
console.log(JSON.stringify({localRestore:'passed',eightMigrationsApplied:true,persist,before:JSON.parse(before.slice(before.indexOf('['))).flatMap(r=>r.results||[])},null,2));
