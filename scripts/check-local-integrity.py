"""Read-only inspection of Wrangler's actual local SQLite files, including their WAL."""
import pathlib,sqlite3,json
root=pathlib.Path(__file__).resolve().parent.parent
state=root/'.local/state/v3/d1';matches=[]
for path in state.rglob('*.sqlite'):
    db=sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)
    try:
        if db.execute("SELECT 1 FROM sqlite_schema WHERE name='properties'").fetchone():
            integrity=db.execute('PRAGMA integrity_check').fetchall();foreign=db.execute('PRAGMA foreign_key_check').fetchall()
            assert integrity==[('ok',)],'Local integrity check failed'
            assert not foreign,'Local foreign key violations: '+str(len(foreign))
            matches.append({'integrity':'ok','foreignKeyViolations':0})
    finally:db.close()
assert len(matches)==1,'Expected exactly one local application database'
print(json.dumps(matches[0]))
