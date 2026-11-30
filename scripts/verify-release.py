"""Compare native Wrangler rehearsal/remote export with the original export plus pending SQL."""
from pathlib import Path
import sqlite3,json,hashlib,re,sys
root=Path(__file__).resolve().parent.parent
state=json.loads((root/'.local/release/current.json').read_text());folder=Path(state['folder']);phase=sys.argv[1]
assert phase in ['local','before','remote']
expected=sqlite3.connect(':memory:');expected.row_factory=sqlite3.Row
expected.executescript((folder/'backup.sql').read_text(encoding='utf-8-sig'))
oldnames=[r[0] for r in expected.execute('SELECT name FROM d1_migrations ORDER BY id')]
assert oldnames==state['baselineMigrations'],'Baseline history changed'
files=sorted((root/'migrations').glob('*.sql'))
for p in files:
    assert hashlib.sha256(p.read_bytes()).hexdigest()==state['migrationHashes'][p.name],'Migration changed after rehearsal'
    if phase!='before' and p.name not in oldnames:expected.executescript(p.read_text(encoding='utf-8-sig'))
if phase=='local':
    candidates=[]
    for path in (folder/'state/v3/d1').rglob('*.sqlite'):
        db=sqlite3.connect(path.as_uri()+'?mode=ro',uri=True);db.row_factory=sqlite3.Row
        if db.execute("SELECT 1 FROM sqlite_schema WHERE name='properties'").fetchone():candidates.append(db)
        else:db.close()
    assert len(candidates)==1;actual=candidates[0]
else:
    actual=sqlite3.connect(':memory:');actual.row_factory=sqlite3.Row
    actual.executescript((folder/('fresh-before.sql' if phase=='before' else 'remote-after.sql')).read_text(encoding='utf-8-sig'))
def norm(sql):
    tokens=re.findall(r"'(?:''|[^'])*'|\"(?:\"\"|[^\"])*\"|`[^`]*`|\[[^\]]*\]|\w+|[^\s]",sql or '')
    return ' '.join(t if t.startswith("'") else t[1:-1].lower() if t.startswith(('"','`','[')) else t.lower() for t in tokens).replace('if not exists ','')
def schema(db):return {(r['type'],r['name']):norm(r['sql']) for r in db.execute("SELECT type,name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name!='d1_migrations'")}
assert schema(actual)==schema(expected),'Schema mismatch; STOP before further remote writes'
counts={}
for row in expected.execute("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name!='d1_migrations'"):
    table=row[0];keys=[r['name'] for r in expected.execute('PRAGMA table_info('+table+')') if r['pk']]
    query='SELECT * FROM '+table+' ORDER BY '+','.join(keys)
    assert [dict(r) for r in actual.execute(query)]==[dict(r) for r in expected.execute(query)],'Data mismatch: '+table
    counts[table]=actual.execute('SELECT COUNT(*) FROM '+table).fetchone()[0]
assert actual.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
assert not actual.execute('PRAGMA foreign_key_check').fetchall()
names=[r[0] for r in actual.execute('SELECT name FROM d1_migrations ORDER BY id')]
assert names==(oldnames if phase=='before' else [p.name for p in files]),'Migration history mismatch'
assert [counts[t] for t in ['properties','room_options','charges','amenities','destinations']]==[48,15,53,53,4]
if phase!='before':
    assert counts['property_photos']==11
    assert actual.execute("SELECT COUNT(*) FROM property_photos WHERE image_origin='gemini_ai' AND status='approved' AND rights_confirmed=1").fetchone()[0]==11
    for gender in ['men','women']:
        assert actual.execute("SELECT COUNT(*) FROM room_options r JOIN properties p ON p.id=r.property_id WHERE p.is_hidden=0 AND r.gender_policy=? AND p.gender_policy IN (?,'mixed_separate') AND p.listing_status IN ('approved','candidate','demo')",(gender,gender)).fetchone()[0]>0
report={'result':'passed','phase':phase,'counts':counts,'migrations':names,'integrity':'ok','foreignKeyViolations':0,'allRowsMatchExpected':True}
(folder/(phase+'-verification.json')).write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
