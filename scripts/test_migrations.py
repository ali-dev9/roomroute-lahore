"""Run additive migrations against an isolated SQLite copy, never the reference DB."""
import sqlite3, pathlib, tempfile, hashlib, json
root=pathlib.Path(__file__).resolve().parent.parent
files=list((root/'database').iterdir())
before={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in files if p.is_file()}
with tempfile.TemporaryDirectory(prefix='roomroute-migrations-') as temp:
    db=sqlite3.connect(':memory:')
    db.execute('PRAGMA foreign_keys=ON')
    db.executescript((root/'database/schema.sql').read_text())
    db.executescript((root/'database/seed.sql').read_text())
    baseline={t:{row[:2] if t=='amenities' else row[0]:row for row in db.execute('SELECT * FROM '+t)} for t in ['properties','room_options','charges','amenities','destinations']}
    old_columns={t:len(db.execute('PRAGMA table_info('+t+')').fetchall()) for t in baseline}
    # First upgrade is strictly additive except the documented refund backfill.
    paths=sorted((root/'migrations').glob('*.sql'))
    for path in paths:
        db.executescript(path.read_text())
    for table,old in baseline.items():
        after={r[:2] if table=='amenities' else r[0]:r for r in db.execute('SELECT * FROM '+table)}
        assert set(old)==set(after),f'{table}: IDs changed'
        for key,row in old.items():
            row=list(row)
            if table=='properties' and key.startswith('demo-d'):
                names=['Cedar Lane Residence','Canal Grove House','Juniper Court','Maple Courtyard','Willow Study House','Rosewood Residence','Magnolia House','Olive Garden Rooms'];row[1]=names[int(key[-2:])-1]
            if table=='room_options' and key.startswith('room-d'):
                names=['Courtyard Shared Room (3 beds)','Canal View Shared Room (2 beds)','Garden Private Room','Upper Floor Private Room','Study Wing Shared Room (3 beds)','Rosewood Shared Room (2 beds)','Magnolia Private Room','Olive Private Room'];row[2]=names[int(key[-2:])-1]
            row=tuple(row)
            if table=='room_options' and key=='room-d06':
                expected=list(row); expected[10]=None; expected[11]='Demo partial refund: 50% within 30 days after move-out, less documented damage costs.'
                assert after[key][:old_columns[table]]==tuple(expected)
            elif table=='room_options' and key=='room-d08':
                expected=list(row); expected[10]=0; expected[11]='Demo non-refundable deposit: no deposit refund on move-out.'
                assert after[key][:old_columns[table]]==tuple(expected)
            else:
                assert after[key][:old_columns[table]]==row,f'{table}:{key}: legacy values changed'
    assert db.execute('PRAGMA integrity_check').fetchone()==('ok',)
    assert not db.execute('PRAGMA foreign_key_check').fetchall()
    assert db.execute("SELECT refund_policy FROM room_options WHERE id='r25a'").fetchone()==('refundable',)
    assert db.execute("SELECT refund_policy,deposit_refundable FROM room_options WHERE id='room-d06'").fetchone()==('partial',None)
    assert db.execute("SELECT refund_policy,deposit_refundable FROM room_options WHERE id='room-d08'").fetchone()==('non_refundable',0)
    def rejected(sql):
        try: db.execute(sql)
        except sqlite3.IntegrityError: return
        raise AssertionError('Constraint did not reject: '+sql)
    rejected("UPDATE properties SET property_type='hotel' WHERE id='lead-01'")
    rejected("UPDATE room_options SET refund_policy='partial',deposit_refundable=1 WHERE id='room-d01'")
    rejected("INSERT INTO field_evidence VALUES('bad','properties','missing','description','owner_reported',NULL,NULL,NULL)")
    rejected("INSERT INTO field_evidence VALUES('bad','properties','lead-01','secret','owner_reported',NULL,NULL,NULL)")
    rejected("INSERT INTO property_photos(id,property_id,image_url,alt_text,room_id) VALUES('bad','lead-01','/bad','bad','room-d01')")
    rejected("INSERT INTO field_evidence VALUES('bad','properties','lead-01','billing_scope','owner_reported',NULL,NULL,NULL)")
    rejected("UPDATE room_options SET gender_policy='women' WHERE id='room-d01'")
    rejected("UPDATE properties SET min_stay_months=3 WHERE id='demo-d01'")
    rejected("INSERT INTO property_photos(id,property_id,image_url,alt_text,status,rights_confirmed,image_origin) VALUES('bad','demo-d01','/bad','bad','approved',1,'unknown')")
    rejected("INSERT INTO property_photos(id,property_id,image_url,alt_text,image_origin) VALUES('bad','demo-d01','/bad','bad','unlabelled_ai')")
    assert db.execute("SELECT COUNT(*) FROM properties WHERE listing_status='demo' AND name LIKE '%Demo%'").fetchone()==(0,)
    assert db.execute("SELECT COUNT(*) FROM properties").fetchone()==(48,)
    assert db.execute("SELECT COUNT(*) FROM property_photos WHERE provider_asset_id LIKE 'cloudinary-public:%' AND image_origin='gemini_ai' AND status='approved'").fetchone()==(11,)
    print(json.dumps({'migration_files':[p.name for p in paths],'preserved_properties':len(baseline['properties']),'preserved_room_ids':len(baseline['room_options']),'foreign_keys':'passed','integrity':'ok','refund_backfill':'passed','constraint_checks':10,'result':'passed'},indent=2))
    db.close()
after={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in files if p.is_file()}
assert before==after,'Original database files changed'
print('Original schema, seed and SQLite SHA-256 unchanged.')
