// Explicit remote administrative operations. scripts/db.mjs remains local-only.
// Output is captured privately: exports can contain signed download URLs and user data.
import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,existsSync,statSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const config='wrangler.remote.jsonc',dbName='roomroute-lahore';
const destination=resolve('.local/backups/remote-'+new Date().toISOString().replace(/[:.]/g,'-'));
const check=spawnSync('git',['check-ignore','--quiet','--',join(destination,'backup.sql')]);
if(check.status!==0)throw Error('Backup destination must be ignored by Git');
const branch=spawnSync('git',['branch','--show-current'],{encoding:'utf8'}).stdout.trim();
if(branch!=='feat/remote-d1-deployment')throw Error('Unexpected branch; stopping');
mkdirSync(destination,{recursive:true});mkdirSync('.local/logs',{recursive:true});
writeFileSync('.local/remote-backup-location.txt',destination);
function run(args,log){const r=spawnSync(process.execPath,[resolve('node_modules/wrangler/bin/wrangler.js'),...args,'--config',config],{encoding:'utf8',maxBuffer:20*1024*1024,env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:resolve('.local/logs')}});writeFileSync(join(destination,log),r.stdout+'\n'+r.stderr);if(r.status!==0)throw Error(`Wrangler failed (${r.status}); inspect the private ${log} log. No raw output printed.`);return r.stdout;}
run(['d1','export',dbName,'--remote','--output',join(destination,'backup.sql')],'export.log');
const file=join(destination,'backup.sql');if(!existsSync(file)||statSync(file).size===0)throw Error('Remote export missing or empty');
const buffer=readFileSync(file);const sql=buffer.toString('utf8');if(!/CREATE TABLE/i.test(sql)||! /INSERT INTO/i.test(sql))throw Error('Full SQL schema/data export could not be confirmed');
writeFileSync(join(destination,'manifest.json'),JSON.stringify({database:dbName,databaseId:'20edae02-3570-44cb-9258-97d2778e107c',date:new Date().toISOString(),branch,bytes:buffer.length,sha256:createHash('sha256').update(buffer).digest('hex'),readable:true,fullSchemaAndData:true},null,2));
const query="SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE '_cf_%' AND name NOT LIKE 'sqlite_%' ORDER BY type,name;";
const output=run(['d1','execute',dbName,'--remote','--command',query,'--json'],'remote-schema.log');
const schema=JSON.parse(output.slice(output.indexOf('[')));writeFileSync(join(destination,'remote-schema.json'),JSON.stringify(schema,null,2));
const tables=schema.flatMap(r=>r.results||[]).filter(r=>r.type==='table').map(r=>r.name);
const expected=['properties','room_options','charges','amenities','property_photos','property_contacts','destinations','owner_submissions'];
if(expected.some(t=>!tables.includes(t)))throw Error('Missing application table(s): '+expected.filter(t=>!tables.includes(t)).join(', '));
const countSQL='SELECT '+expected.map(t=>`(SELECT COUNT(*) FROM ${t}) AS ${t}`).join(',')+';';
const counts=run(['d1','execute',dbName,'--remote','--command',countSQL,'--json'],'remote-counts.log');writeFileSync(join(destination,'remote-counts.json'),counts);
let history=[];if(tables.includes('d1_migrations')){const h=run(['d1','execute',dbName,'--remote','--command','SELECT * FROM d1_migrations ORDER BY id;','--json'],'remote-history.log');history=JSON.parse(h.slice(h.indexOf('['))).flatMap(r=>r.results||[]);}
writeFileSync(join(destination,'remote-history.json'),JSON.stringify(history,null,2));
console.log(JSON.stringify({backupDirectory:destination,backupBytes:buffer.length,readable:true,schemaAndDataPresent:true,remoteTables:tables,counts:JSON.parse(counts.slice(counts.indexOf('['))).flatMap(r=>r.results||[]),appliedMigrations:history.map(r=>r.name)},null,2));
