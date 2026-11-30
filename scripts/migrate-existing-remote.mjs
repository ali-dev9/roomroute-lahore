// Explicitly authorized migration of the existing remote database, guarded by backup/rehearsal.
import {spawnSync} from 'node:child_process';import {resolve,join} from 'node:path';import {readFileSync,writeFileSync} from 'node:fs';import {createHash} from 'node:crypto';
const directory=readFileSync('.local/remote-backup-location.txt','utf8').trim(),config='wrangler.remote.jsonc';
const read=name=>JSON.parse(readFileSync(join(directory,name),'utf8'));
const manifest=read('manifest.json'),comparison=read('comparison.json'),rehearsal=read('rehearsal-verification.json');
const sha=buffer=>createHash('sha256').update(buffer).digest('hex');
if(manifest.databaseId!=='20edae02-3570-44cb-9258-97d2778e107c'||manifest.sha256!==sha(readFileSync(join(directory,'backup.sql'))))throw Error('Original full backup gate failed');
if(comparison.result!=='passed'||rehearsal.result!=='passed'||rehearsal.applicationQueries!=='passed'||!rehearsal.applicationRowsUnchangedAfterHttpChecks)throw Error('Comparison and complete local rehearsal must pass first');
const branch=spawnSync('git',['branch','--show-current'],{encoding:'utf8'}).stdout.trim();if(branch!==manifest.branch)throw Error('Feature branch changed');
if(spawnSync('git',['check-ignore','--quiet','--',join(directory,'backup.sql')]).status!==0)throw Error('Backup must remain Git-ignored');
for(const [name,digest] of Object.entries(rehearsal.migrationSha256)){if(sha(readFileSync(join('migrations',name)))!==digest)throw Error('Migration changed since rehearsal: '+name);}
if(Object.keys(rehearsal.migrationSha256).length!==8)throw Error('Expected eight rehearsed migrations');
function run(args,log){const r=spawnSync(process.execPath,[resolve('node_modules/wrangler/bin/wrangler.js'),...args,'--config',config],{encoding:'utf8',maxBuffer:24*1024*1024,env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:resolve('.local/logs')}});writeFileSync(join(directory,log),r.stdout+'\n'+r.stderr);if(r.status!==0)throw Error('Wrangler failed; see private '+log+'; stop further remote operations.');}
function verify(phase){const r=spawnSync('python',['scripts/verify-remote-export.py',phase],{encoding:'utf8'});writeFileSync(join(directory,phase+'-verification.log'),r.stdout+'\n'+r.stderr);if(r.status!==0)throw Error('Remote '+phase+' comparison failed: '+r.stderr.slice(-1800));console.log('Remote '+phase+' schema, rows, migration history, integrity and foreign keys: passed.');}
run(['d1','export','roomroute-lahore','--remote','--output',join(directory,'pre-migration.sql')],'pre-migration-export.log');verify('before');
console.log('All required gates passed. Applying only the eight migration files to EXISTING remote D1.');
run(['d1','migrations','apply','roomroute-lahore','--remote'],'remote-migrations.log');
run(['d1','export','roomroute-lahore','--remote','--output',join(directory,'post-migration.sql')],'post-migration-export.log');verify('after');
console.log('Existing remote D1 migrated and checked. No baseline schema/seed execution, recreation or reseeding performed.');
