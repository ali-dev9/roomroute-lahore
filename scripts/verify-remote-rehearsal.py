"""Compare actual Wrangler local D1 to the backup plus the exact eight migrations."""
import pathlib,sqlite3,json,hashlib,re
root=pathlib.Path(__file__).resolve().parent.parent
directory=pathlib.Path((root/'.local/remote-backup-location.txt').read_text().strip())
location=json.loads((directory/'rehearsal-location.json').read_text())
candidates=[]
for p in (pathlib.Path(location['persist'])/'v3/d1').rglob('*.sqlite'):
    db=sqlite3.connect(p.as_uri()+'?mode=ro',uri=True);db.row_factory=sqlite3.Row
    if db.execute("SELECT 1 FROM sqlite_schema WHERE name='properties'").fetchone():candidates.append((p,db))
    else:db.close()
assert len(candidates)==1,'Expected one isolated Wrangler D1 database'
path,actual=candidates[0]
goldpath=directory/'golden-migrated.sqlite'
assert not goldpath.exists(),'Refuse to overwrite the golden rehearsal'
before=sqlite3.connect((directory/'inspection.sqlite').as_uri()+'?mode=ro',uri=True);before.row_factory=sqlite3.Row
gold=sqlite3.connect(goldpath);gold.row_factory=sqlite3.Row;before.backup(gold);gold.execute('PRAGMA foreign_keys=ON')
files=sorted((root/'migrations').glob('*.sql'));assert len(files)==8,'Expected exactly migrations 0001–0008'
for f in files:gold.executescript(f.read_text(encoding='utf-8-sig'))
gold.commit()
def normalize(sql):
    tokens=re.findall(r"'(?:''|[^'])*'|\"(?:\"\"|[^\"])*\"|`[^`]*`|\[[^\]]*\]|\w+|[^\s]",sql or '')
    return ' '.join(t if t.startswith("'") else t[1:-1].lower() if t.startswith(('"','`','[')) else t.lower() for t in tokens).replace('if not exists ','')
def objects(db):return {(r['type'],r['name']):normalize(r['sql']) for r in db.execute("SELECT type,name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name!='d1_migrations'")}
assert objects(gold)==objects(actual),'Rehearsal schema differs from the eight migration files'
tables=[r[0] for r in gold.execute("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
def digest(db,table):
    keys=[r['name'] for r in sorted(db.execute('PRAGMA table_info('+table+')').fetchall(),key=lambda r:r['pk']) if r['pk']]
    rows=[dict(r) for r in db.execute('SELECT * FROM '+table+' ORDER BY '+','.join(keys))]
    return hashlib.sha256(json.dumps(rows,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()
hashes={};counts={}
for table in tables:
    hashes[table]=digest(gold,table)
    assert digest(actual,table)==hashes[table],table+': migrated row values differ'
    counts[table]=actual.execute('SELECT COUNT(*) FROM '+table).fetchone()[0]
assert actual.execute('PRAGMA integrity_check').fetchone()[0]=='ok','Rehearsal integrity failed'
assert not actual.execute('PRAGMA foreign_key_check').fetchall(),'Rehearsal foreign keys failed'
names=[r[0] for r in actual.execute('SELECT name FROM d1_migrations ORDER BY id')]
assert names==[p.name for p in files],'Rehearsal migration history differs'
baseline=['properties','room_options','charges','amenities','destinations']
for table in baseline:
    keys=[r['name'] for r in before.execute('PRAGMA table_info('+table+')') if r['pk']]
    fields=','.join(keys)
    assert set(tuple(r) for r in before.execute('SELECT '+fields+' FROM '+table))==set(tuple(r) for r in actual.execute('SELECT '+fields+' FROM '+table)),table+': baseline IDs changed'
demo=[dict(r) for r in actual.execute("SELECT id,refund_policy,deposit_refundable,deposit_refund_terms FROM room_options WHERE id IN ('room-d06','room-d08') ORDER BY id")]
assert demo[0]['refund_policy']=='partial' and demo[0]['deposit_refundable'] is None
assert demo[1]['refund_policy']=='non_refundable' and demo[1]['deposit_refundable']==0
report={'result':'passed','source':'Export restored and migrated through Wrangler LOCAL D1 in isolated state','counts':counts,'baselineIdsPreserved':True,'allMigratedDataMatchesGolden':True,'tableHashes':hashes,'integrity':'ok','foreignKeyViolations':0,'migrations':names,'demoRefundChanges':demo,'applicationQueries':'pending'}
(directory/'rehearsal-verification.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in report.items() if k!='tableHashes'},indent=2))
actual.close();gold.close();before.close()
