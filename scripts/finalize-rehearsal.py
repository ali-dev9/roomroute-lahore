"""Seal the rehearsal gate after HTTP tests, proving no application rows changed."""
import pathlib,sqlite3,json,hashlib
root=pathlib.Path(__file__).resolve().parent.parent;directory=pathlib.Path((root/'.local/remote-backup-location.txt').read_text().strip())
app=json.loads((directory/'local-application-checks.json').read_text());assert app['result']=='passed' and app['mode']=='local'
report=json.loads((directory/'rehearsal-verification.json').read_text());assert report['result']=='passed'
location=json.loads((directory/'rehearsal-location.json').read_text());candidates=[]
for p in (pathlib.Path(location['persist'])/'v3/d1').rglob('*.sqlite'):
    db=sqlite3.connect(p.as_uri()+'?mode=ro',uri=True);db.row_factory=sqlite3.Row
    if db.execute("SELECT 1 FROM sqlite_schema WHERE name='properties'").fetchone():candidates.append(db)
    else:db.close()
assert len(candidates)==1;db=candidates[0]
for table,digest in report['tableHashes'].items():
    keys=[r['name'] for r in sorted(db.execute('PRAGMA table_info('+table+')').fetchall(),key=lambda r:r['pk']) if r['pk']]
    rows=[dict(r) for r in db.execute('SELECT * FROM '+table+' ORDER BY '+','.join(keys))]
    assert hashlib.sha256(json.dumps(rows,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()==digest,'Read-only HTTP checks changed '+table
report['applicationQueries']='passed';report['httpChecks']=len(app['checks']);report['applicationRowsUnchangedAfterHttpChecks']=True
report['migrationSha256']={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted((root/'migrations').glob('*.sql'))}
(directory/'rehearsal-verification.json').write_text(json.dumps(report,indent=2),encoding='utf-8');db.close()
print(json.dumps({'result':'passed','httpChecks':len(app['checks']),'applicationRowsUnchanged':True,'remoteWriteGate':'ready'},indent=2))
