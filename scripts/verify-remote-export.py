"""Verify fresh pre/post remote exports against the checked local reference."""
import pathlib,sqlite3,json,hashlib,re,sys
root=pathlib.Path(__file__).resolve().parent.parent
directory=pathlib.Path((root/'.local/remote-backup-location.txt').read_text().strip())
phase=sys.argv[1];assert phase in ['before','after','public']
source=directory/({'before':'pre-migration.sql','after':'post-migration.sql','public':'public-after-checks.sql'}[phase])
target=directory/(phase+'-remote.sqlite');assert not target.exists(),'Refuse to overwrite verification snapshot'
actual=sqlite3.connect(target);actual.row_factory=sqlite3.Row
actual.executescript(source.read_text(encoding='utf-8-sig'))
expected=sqlite3.connect((directory/('inspection.sqlite' if phase=='before' else 'golden-migrated.sqlite')).as_uri()+'?mode=ro',uri=True);expected.row_factory=sqlite3.Row
def normalize(sql):
    tokens=re.findall(r"'(?:''|[^'])*'|\"(?:\"\"|[^\"])*\"|`[^`]*`|\[[^\]]*\]|\w+|[^\s]",sql or '')
    return ' '.join(t if t.startswith("'") else t[1:-1].lower() if t.startswith(('"','`','[')) else t.lower() for t in tokens).replace('if not exists ','')
def objects(db):return {(r['type'],r['name']):normalize(r['sql']) for r in db.execute("SELECT type,name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name!='d1_migrations'")}
assert objects(actual)==objects(expected),'Remote '+phase+' schema mismatch; stop'
tables=[r[0] for r in expected.execute("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
counts={}
for table in tables:
    cols=[r['name'] for r in expected.execute('PRAGMA table_info('+table+')') if r['pk']]
    sql='SELECT * FROM '+table+' ORDER BY '+','.join(cols)
    assert [dict(r) for r in actual.execute(sql)]==[dict(r) for r in expected.execute(sql)],'Remote '+phase+' data mismatch: '+table
    counts[table]=actual.execute('SELECT COUNT(*) FROM '+table).fetchone()[0]
assert actual.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
assert not actual.execute('PRAGMA foreign_key_check').fetchall()
history=[]
if actual.execute("SELECT 1 FROM sqlite_schema WHERE name='d1_migrations'").fetchone():history=[r[0] for r in actual.execute('SELECT name FROM d1_migrations ORDER BY id')]
assert history==([] if phase=='before' else [p.name for p in sorted((root/'migrations').glob('*.sql'))]),'Remote migration history mismatch'
report={'result':'passed','phase':phase,'schemaMatches':True,'allApplicationRowsMatch':True,'integrity':'ok','foreignKeyViolations':0,'counts':counts,'migrations':history,'exportBytes':source.stat().st_size,'exportSha256':hashlib.sha256(source.read_bytes()).hexdigest()}
(directory/(phase+'-remote-verification.json')).write_text(json.dumps(report,indent=2),encoding='utf-8')
actual.close();expected.close();print(json.dumps(report,indent=2))
