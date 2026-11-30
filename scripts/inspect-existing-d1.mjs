// Explicit SELECT/PRAGMA inspection only. Never applies migrations, creates tables or seeds.
import {spawnSync} from 'node:child_process';import {createHash} from 'node:crypto';import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';import {resolve} from 'node:path';
const phase=process.argv[2];if(!['before','after'].includes(phase))throw Error('Use before or after');
mkdirSync('.local/reviews',{recursive:true});
const run=sql=>{const r=spawnSync(process.execPath,[resolve('node_modules/wrangler/bin/wrangler.js'),'d1','execute','roomroute-lahore','--remote','--config','wrangler.remote.jsonc','--command',sql,'--json'],{encoding:'utf8',maxBuffer:24*1024*1024,env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false',WRANGLER_LOG_PATH:resolve('.local/logs')}});if(r.status!==0){writeFileSync('.local/reviews/d1-inspection-error.log',r.stdout+'\n'+r.stderr);throw Error('Read-only inspection failed; see private local log');}return JSON.parse(r.stdout.slice(r.stdout.indexOf('['))).flatMap(r=>r.results||[]);};
const schema=run("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type,name;");
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex'),tables={};
for(const table of schema.filter(r=>r.type==='table').map(r=>r.name)){
 if(!/^[a-z][a-z0-9_]*$/.test(table))throw Error('Unexpected table identifier');
 const rows=run('SELECT * FROM '+table+';').map(row=>Object.fromEntries(Object.entries(row).sort(([a],[b])=>a.localeCompare(b))));rows.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 tables[table]={count:rows.length,sha256:sha(rows)};
}
const migrationNames=run('SELECT name FROM d1_migrations ORDER BY id;').map(r=>r.name);
const report={database:'roomroute-lahore',databaseId:'20edae02-3570-44cb-9258-97d2778e107c',readOnly:true,schemaSha256:sha(schema),tables,migrationNames};
if(phase==='after'){const before=JSON.parse(readFileSync('.local/reviews/hackathon-remote-before.json','utf8'));if(JSON.stringify(before)!==JSON.stringify(report))throw Error('Remote state differs from before; inspect snapshots, do not modify remote D1');}
writeFileSync('.local/reviews/hackathon-remote-'+phase+'.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({result:'passed',phase,readOnly:true,properties:tables.properties.count,rooms:tables.room_options.count,charges:tables.charges.count,amenities:tables.amenities.count,destinations:tables.destinations.count,appliedMigrations:migrationNames.length,unchanged:phase==='after'?true:undefined},null,2));
