// Explicit user-run release gates. preflight is remote-read-only; apply/deploy require --approve.
import {spawnSync} from 'node:child_process';import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';import {resolve,join} from 'node:path';import {createHash} from 'node:crypto';import {parseEnv} from 'node:util';
const action=process.argv[2];if(!['preflight','apply','deploy'].includes(action))throw Error('Use preflight, apply --approve, or deploy --approve');
if(action!=='preflight'&&!process.argv.includes('--approve'))throw Error('Explicit --approve is required; review migrations and release instructions first');
const config='wrangler.remote.jsonc',wrangler=resolve('node_modules/wrangler/bin/wrangler.js'),sha=b=>createHash('sha256').update(b).digest('hex');mkdirSync('.local/release',{recursive:true});
let state=action==='preflight'?{folder:resolve('.local/release/'+new Date().toISOString().replace(/[:.]/g,'-')),branch:spawnSync('git',['branch','--show-current'],{encoding:'utf8'}).stdout.trim(),migrationHashes:{}}:JSON.parse(readFileSync('.local/release/current.json','utf8'));mkdirSync(state.folder,{recursive:true});
const cfg=JSON.parse(readFileSync(config,'utf8'));if(cfg.d1_databases[0].database_id!=='20edae02-3570-44cb-9258-97d2778e107c'||cfg.vars.PUBLIC_READ_ONLY!=='true'||cfg.vars.SUBMISSIONS_ENABLED!=='false'||cfg.vars.UPLOAD_PROVIDER!=='disabled')throw Error('Unsafe release target or public write configuration');
if(spawnSync('git',['check-ignore','--quiet','--',join(state.folder,'backup.sql')]).status!==0)throw Error('Backup folder must be ignored');
const env={...process.env,CI:'true',WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:resolve('.local/logs')};
function cli(args,log,input){const r=spawnSync(process.execPath,[wrangler,...args],{encoding:'utf8',input,maxBuffer:24*1024*1024,env});writeFileSync(join(state.folder,log),r.stdout+'\n'+r.stderr);if(r.status!==0)throw Error('Operation failed; inspect ignored '+log+' locally; no raw output/credentials printed');return r.stdout;}
function verify(phase){const r=spawnSync('python',['scripts/verify-release.py',phase],{encoding:'utf8'});writeFileSync(join(state.folder,phase+'-verify.log'),r.stdout+'\n'+r.stderr);if(r.status!==0)throw Error('Verification failed: '+r.stderr.slice(-1200));console.log(phase+': full schema/data, history, IDs/counts, integrity and foreign keys passed');}
const save=()=>writeFileSync('.local/release/current.json',JSON.stringify(state,null,2));
if(action==='preflight'){
 for(const name of readdirSync('migrations').filter(n=>n.endsWith('.sql')).sort())state.migrationHashes[name]=sha(readFileSync(join('migrations',name)));
 cli(['d1','export','roomroute-lahore','--remote','--config',config,'--output',join(state.folder,'backup.sql')],'export.log');
 const sql=readFileSync(join(state.folder,'backup.sql'));if(!sql.length||!sql.toString().includes('CREATE TABLE'))throw Error('Backup missing/unreadable');state.backupSha256=sha(sql);
 const history=cli(['d1','execute','roomroute-lahore','--remote','--config',config,'--command','SELECT name FROM d1_migrations ORDER BY id;','--json'],'history.log');state.baselineMigrations=JSON.parse(history.slice(history.indexOf('[')))[0].results.map(r=>r.name);
 const expected=Object.keys(state.migrationHashes).filter(n=>n.startsWith('000')&&!n.startsWith('0009'));
 if(JSON.stringify(state.baselineMigrations)!==JSON.stringify(expected))throw Error('Expected existing migrations 0001–0008. History differs; stop and inspect before any remote write.');save();
 cli(['d1','execute','DB','--local','--config','wrangler.rehearsal.jsonc','--persist-to',join(state.folder,'state'),'--file',join(state.folder,'backup.sql')],'restore.log');
 cli(['d1','migrations','apply','DB','--local','--config','wrangler.rehearsal.jsonc','--persist-to',join(state.folder,'state')],'rehearsal.log');verify('local');state.rehearsalPassed=true;save();console.log('Backup exists/readable and migration 0009–0010 rehearsal passed. Remote D1 unchanged.');
}
if(action==='apply'){
 if(!state.rehearsalPassed||sha(readFileSync(join(state.folder,'backup.sql')))!==state.backupSha256)throw Error('Preflight/full backup gate missing');
 cli(['d1','export','roomroute-lahore','--remote','--config',config,'--output',join(state.folder,'fresh-before.sql')],'fresh-export.log');verify('before');
 cli(['d1','migrations','apply','roomroute-lahore','--remote','--config',config],'apply.log');
 cli(['d1','export','roomroute-lahore','--remote','--config',config,'--output',join(state.folder,'remote-after.sql')],'after-export.log');verify('remote');state.remoteVerified=true;save();console.log('Existing D1 upgraded with pending migrations only. No recreation or reseed.');
}
if(action==='deploy'){
 if(!state.remoteVerified)throw Error('Verified remote migration is required before deployment');
 for(const [name,digest] of Object.entries(state.migrationHashes))if(sha(readFileSync(join('migrations',name)))!==digest)throw Error('Migration changed after verification');
 const secrets=parseEnv(readFileSync('.dev.vars.local','utf8'));for(const key of ['CLOUDINARY_CLOUD_NAME','ORS_API_KEY'])if(!secrets[key])throw Error('Required private local provider configuration is missing');
 // Upload reviewed source first, then add only the secrets needed for read-only release.
 cli(['versions','upload','--config',config],'version-upload.log');
 cli(['versions','secret','bulk','--config',config],'secret-stage.log',JSON.stringify({CLOUDINARY_CLOUD_NAME:secrets.CLOUDINARY_CLOUD_NAME,ORS_API_KEY:secrets.ORS_API_KEY}));
 const output=cli(['versions','list','--config',config,'--json'],'versions.log');const versions=JSON.parse(output.slice(output.indexOf('[')));const id=versions.sort((a,b)=>a.metadata.created_on.localeCompare(b.metadata.created_on)).at(-1)?.id;if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Cannot identify final staged version; no deployment performed');
 const detailsText=cli(['versions','view',id,'--config',config,'--json'],'staged-version.log');const details=JSON.parse(detailsText.slice(detailsText.indexOf('{')));const bindings=details.resources?.bindings||[];
 for(const name of ['CLOUDINARY_CLOUD_NAME','ORS_API_KEY'])if(!bindings.some(binding=>binding.name===name&&binding.type==='secret_text'))throw Error('Required secret binding missing from final version; no deployment performed');
 for(const [name,value] of [['PUBLIC_READ_ONLY','true'],['SUBMISSIONS_ENABLED','false'],['UPLOAD_PROVIDER','disabled']])if(!bindings.some(binding=>binding.name===name&&binding.text===value))throw Error('Read-only version guard failed; no deployment performed');
 cli(['versions','deploy',id+'@100%','--yes','--config',config],'deployment.log');state.deployedVersion=id;save();console.log('Read-only deployment complete: '+cfg.vars.APP_ORIGIN);
}
