// Deploy only the gated read-only build. No account login, provider activation or Git writes.
import {spawnSync} from 'node:child_process';import {resolve,join} from 'node:path';import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
if(!process.argv.includes('--deploy'))throw Error('Explicit --deploy argument required');
const directory=readFileSync('.local/remote-backup-location.txt','utf8').trim();
const report=JSON.parse(readFileSync(join(directory,'after-remote-verification.json'),'utf8'));if(report.result!=='passed'||!Array.isArray(report.migrations))throw Error('Post-migration remote verification must pass first');
const requiredMigrations=readdirSync('migrations').filter(name=>name.endsWith('.sql')).sort();
if(requiredMigrations.some(name=>!report.migrations.includes(name)))throw Error('New migration requires user review, remote rehearsal/application and a fresh verification report before deployment.');
const manifest=JSON.parse(readFileSync(join(directory,'manifest.json'),'utf8'));
if(spawnSync('git',['branch','--show-current'],{encoding:'utf8'}).stdout.trim()!==manifest.branch)throw Error('Feature branch changed');
const path='wrangler.remote.jsonc',config=JSON.parse(readFileSync(path,'utf8'));
if(config.vars.PUBLIC_READ_ONLY!=='true'||config.vars.SUBMISSIONS_ENABLED!=='false'||config.vars.UPLOAD_PROVIDER!=='disabled'||config.define.__LOCAL_DEV__!=='false'||config.d1_databases[0].database_id!==manifest.databaseId)throw Error('Unsafe public deployment configuration');
if(config.vars.ADMIN_ISSUER||config.vars.ADMIN_AUDIENCE||config.vars.ADMIN_ALLOWLIST)throw Error('Public admin must remain unconfigured');
if(!/^https:\/\/roomroute-lahore\.[a-z0-9-]+\.workers\.dev$/.test(config.vars.APP_ORIGIN))throw Error('Exact HTTPS application origin must be configured before deployment');
function run(args,log){const r=spawnSync(process.execPath,[resolve('node_modules/wrangler/bin/wrangler.js'),...args,'--config',path],{encoding:'utf8',maxBuffer:24*1024*1024,env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:resolve('.local/logs')}});writeFileSync(join(directory,log),r.stdout+'\n'+r.stderr);if(r.status!==0)throw Error('Wrangler failed; inspect private '+log+'.');return r.stdout;}
run(['deploy','--dry-run'],'deploy-dry-run.log');console.log('Worker/static asset deployment dry-run passed.');
let output=run(['deploy'],'deploy.log');const url=output.match(/https:\/\/roomroute-lahore\.[a-z0-9-]+\.workers\.dev/)?.[0];if(!url)throw Error('Deployment returned no expected public URL; inspect private deploy.log');
if(config.vars.APP_ORIGIN!==url){config.vars.APP_ORIGIN=url;writeFileSync(path,JSON.stringify(config,null,2)+'\n');output=run(['deploy'],'deploy-canonical-origin.log');}
writeFileSync(join(directory,'deployment.json'),JSON.stringify({url,branch:manifest.branch,readOnly:true,submissionsEnabled:false,uploads:'disabled',admin:'disabled',deployedAt:new Date().toISOString(),version:output.match(/Current Version ID:\s*([a-f0-9-]+)/)?.[1]||null},null,2));console.log(JSON.stringify({url,readOnly:true,submissionsEnabled:false,uploads:'disabled',admin:'disabled',canonicalOrigin:url},null,2));
