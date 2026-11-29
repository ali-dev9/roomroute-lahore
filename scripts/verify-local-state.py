"""Read-only verification of actual Wrangler-persisted LOCAL D1 files, not a DB substitute."""
import sqlite3,pathlib,json,hashlib
root=pathlib.Path(__file__).resolve().parent.parent
files=list((root/'.local/state/v3/d1').rglob('*.sqlite'))
found=[]
for path in files:
    connection=sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)
    if connection.execute("SELECT 1 FROM sqlite_schema WHERE name='properties'").fetchone():found.append((path,connection))
    else:connection.close()
assert len(found)==1,f'Expected one actual local D1 application DB; found {len(found)}'
path,db=found[0];db.row_factory=sqlite3.Row
baseline=sqlite3.connect((root/'database/roomroute-lahore.sqlite').as_uri()+'?mode=ro',uri=True);baseline.row_factory=sqlite3.Row
assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
assert not db.execute('PRAGMA foreign_key_check').fetchall()
preserved={}
for table in ['properties','room_options','charges','amenities','destinations']:
    rows=baseline.execute('SELECT * FROM '+table).fetchall();preserved[table]=len(rows)
    for old in rows:
        expected=dict(old)
        if table=='room_options' and old['id']=='room-d06':expected['deposit_refundable']=None;expected['deposit_refund_terms']='Demo partial refund: 50% within 30 days after move-out, less documented damage costs.'
        if table=='room_options' and old['id']=='room-d08':expected['deposit_refundable']=0;expected['deposit_refund_terms']='Demo non-refundable deposit: no deposit refund on move-out.'
        if table=='amenities':actual=db.execute('SELECT * FROM amenities WHERE property_id=? AND amenity=?',(old['property_id'],old['amenity'])).fetchone()
        else:actual=db.execute('SELECT * FROM '+table+' WHERE id=?',(old['id'],)).fetchone()
        assert actual is not None,(table,'Missing baseline row')
        for key,value in expected.items():
            # schema/seed use DEFAULT CURRENT_TIMESTAMP, so a new local import differs
            # from the separately supplied binary snapshot's creation timestamp.
            if table=='properties' and key=='created_at':assert actual[key];continue
            assert actual[key]==value,(table,key,'Baseline value changed')
names=[row[0] for row in db.execute('SELECT name FROM d1_migrations ORDER BY id')]
expected_names=[p.name for p in sorted((root/'migrations').glob('*.sql'))]
assert names==expected_names,(names,expected_names)
counts={table:db.execute('SELECT COUNT(*) FROM '+table).fetchone()[0] for table in ['properties','room_options','charges','amenities','destinations','owner_submissions','property_photos','property_contacts','submission_sessions','staged_photos','upload_jobs']}
review_states=[dict(r) for r in db.execute('SELECT review_status,COUNT(*) count FROM owner_submissions GROUP BY review_status')]
report={'date':__import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat(),'result':'passed','source':'Actual Wrangler .local/state/v3/d1 SQLite file, opened mode=ro in an independent Python process','file':str(path.relative_to(root)),'integrity':'ok','foreignKeys':'passed','baselineRowsPreserved':preserved,'migrations':names,'counts':counts,'submissionReviewStates':review_states,'notes':'Two documented fictional refund scenarios supersede demo terms. Default created_at timestamps reflect the new SQL seed import, not the supplied binary snapshot. No remote connection; no DB write performed.'}
(root/'verification').mkdir(exist_ok=True);(root/'verification/local-d1-results.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report,indent=2));baseline.close();db.close()
