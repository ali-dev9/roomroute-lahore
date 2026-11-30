"""Fail-closed preflight. Read remote export; write only isolated local inspection files."""
import pathlib,sqlite3,json,re,hashlib,sys
root=pathlib.Path(__file__).resolve().parent.parent
directory=pathlib.Path((root/'.local/remote-backup-location.txt').read_text().strip()).resolve()
assert directory.is_relative_to((root/'.local/backups').resolve()),'Backup must stay in ignored local backups'
backup=directory/'backup.sql'
manifest=json.loads((directory/'manifest.json').read_text())
assert hashlib.sha256(backup.read_bytes()).hexdigest()==manifest['sha256'],'Backup checksum changed'
inspection=directory/'inspection.sqlite'
assert not inspection.exists(),'Inspection DB already exists; do not overwrite it'
actual=sqlite3.connect(inspection);actual.row_factory=sqlite3.Row
actual.executescript(backup.read_text(encoding='utf-8-sig'))
actual.execute('PRAGMA foreign_keys=ON')
expected=sqlite3.connect(':memory:');expected.row_factory=sqlite3.Row
expected.executescript((root/'database/schema.sql').read_text(encoding='utf-8-sig'))
expected.executescript((root/'database/seed.sql').read_text(encoding='utf-8-sig'))
tables=['properties','room_options','charges','amenities','property_photos','property_contacts','destinations','owner_submissions']
def normalized(sql):
    tokens=re.findall(r"'(?:''|[^'])*'|\"(?:\"\"|[^\"])*\"|`[^`]*`|\[[^\]]*\]|\w+|[^\s]",sql or '')
    result=[]
    for t in tokens:
        if t.startswith("'"):result.append(t)
        elif t.startswith(('"','`','[')):result.append(t[1:-1].lower())
        else:result.append(t.lower())
    return ' '.join(result).replace('if not exists ','')
def objects(db):return {(r['type'],r['name']):normalized(r['sql']) for r in db.execute("SELECT type,name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name!='d1_migrations'")}
mismatches=[];aobj,eobj=objects(actual),objects(expected)
for key in sorted(set(aobj)|set(eobj)):
    if aobj.get(key)!=eobj.get(key):mismatches.append(f'{key[0]} {key[1]}: missing, unexpected or different DDL/constraints')
counts={t:actual.execute('SELECT COUNT(*) FROM '+t).fetchone()[0] for t in tables}
expected_counts={t:expected.execute('SELECT COUNT(*) FROM '+t).fetchone()[0] for t in tables}
for t in tables:
    if counts[t]!=expected_counts[t]:mismatches.append(f'{t}: count {counts[t]}, expected {expected_counts[t]}')
    keys=[r['name'] for r in expected.execute('PRAGMA table_info('+t+')') if r['pk']]
    columns=','.join(keys)
    if set(tuple(r) for r in actual.execute('SELECT '+columns+' FROM '+t))!=set(tuple(r) for r in expected.execute('SELECT '+columns+' FROM '+t)):mismatches.append(t+': baseline primary-key set differs')
remote_counts=json.loads((directory/'remote-counts.json').read_text())[0]['results'][0]
if remote_counts!=counts:mismatches.append('Remote live counts differ from exported backup counts')
history=json.loads((directory/'remote-history.json').read_text())
if history:mismatches.append('Remote already has migration history; expected all eight migrations pending')
integrity=[r[0] for r in actual.execute('PRAGMA integrity_check')]
foreign_keys=[tuple(r) for r in actual.execute('PRAGMA foreign_key_check')]
if integrity!=['ok']:mismatches.append('Backup integrity check failed')
if foreign_keys:mismatches.append('Backup foreign-key check failed')
report={'result':'passed' if not mismatches else 'failed','backupReadable':True,'backupBytes':backup.stat().st_size,'schemaMatched':not any('DDL' in m for m in mismatches),'expectedCounts':expected_counts,'actualCounts':counts,'baselineIdsMatched':not any('primary-key' in m for m in mismatches),'integrity':integrity,'foreignKeyViolations':len(foreign_keys),'migrationHistory':history,'mismatches':mismatches}
(directory/'comparison.json').write_text(json.dumps(report,indent=2))
actual.close();expected.close();print(json.dumps(report,indent=2))
if mismatches:sys.exit(1)
