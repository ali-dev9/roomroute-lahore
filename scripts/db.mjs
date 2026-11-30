import {spawnSync} from 'node:child_process';
import {mkdirSync,copyFileSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const mode=process.argv[2];
const executable=resolve('node_modules/wrangler/bin/wrangler.js');
function wrangler(args){ const r=spawnSync(process.execPath,[executable,'d1',...args,'--env','local','--local','--persist-to','.local/state'],{encoding:'utf8',env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:resolve('.local/logs'),XDG_CONFIG_HOME:resolve('.local/config')}}); if(r.status!==0)throw Error(r.stderr||r.stdout); return r.stdout; }
function query(sql){const raw=wrangler(['execute','DB','--command',sql,'--json']);const start=raw.indexOf('[');return JSON.parse(raw.slice(start))[0].results;}
mkdirSync('.local/baseline',{recursive:true});
if(mode==='setup'){
 const tables=query("SELECT name FROM sqlite_schema WHERE type='table' AND name='properties'");
 if(tables.length){console.log('Existing local application tables detected; skipping baseline import.');}
 else {
  for(const f of ['schema.sql','seed.sql']){copyFileSync('database/'+f,'.local/baseline/'+f);console.log(wrangler(['execute','DB','--file','.local/baseline/'+f]));}
 }
}
if(mode==='setup'||mode==='migrate')console.log(wrangler(['migrations','apply','DB']));
if(['setup','check','migrate'].includes(mode)){
 // workerd restricts integrity_check through its SQL authorizer. Inspect the actual
 // local SQLite file read-only with Python rather than weakening the runtime policy.
 const check=spawnSync('python',['scripts/check-local-integrity.py'],{encoding:'utf8'});
 if(check.status!==0)throw Error(check.stderr||check.stdout);
 console.log(JSON.stringify({...JSON.parse(check.stdout),counts:query('SELECT (SELECT COUNT(*) FROM properties) properties,(SELECT COUNT(*) FROM room_options) rooms,(SELECT COUNT(*) FROM destinations) destinations'),migrations:query('SELECT * FROM d1_migrations')},null,2));
}else throw Error('Use setup, migrate or check. Remote operation is intentionally not supported.');
