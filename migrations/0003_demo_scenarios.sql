-- FICTIONAL DEMOS ONLY. No researched rows or original fields are overwritten.
UPDATE properties SET property_type='hostel',description='Fictional monthly accommodation for demonstrating RoomRoute. No actual vacancy, contact or building entrance is represented.' WHERE listing_status='demo';
UPDATE room_options SET room_type=CASE WHEN beds_per_room=1 THEN 'private' ELSE 'shared' END,min_stay_months=1,entry_hours='Demo: 6 AM–11 PM',visitor_policy='Demo: visitors in shared lounge until 8 PM',notice_period_days=30 WHERE rent_basis='demo';
UPDATE charges SET payer=CASE WHEN policy IN ('included','not_offered') THEN 'owner' ELSE 'resident' END,applies_when=CASE WHEN policy='optional_extra' THEN 'on_selection' ELSE 'always' END,billing_scope=CASE kind WHEN 'electricity' THEN 'base_electricity' WHEN 'ac_electricity' THEN 'ac_only' ELSE 'service' END WHERE amount_basis='demo';
UPDATE charges SET estimate_monthly_pkr=2000,estimate_basis='demo',estimate_checked_at='2026-11-29' WHERE id IN ('room-d02-electricity','room-d06-electricity');
UPDATE charges SET estimate_monthly_pkr=3000,estimate_basis='demo',estimate_checked_at='2026-11-29' WHERE id='room-d06-ac_electricity';
UPDATE room_options SET refund_policy='partial',deposit_refundable=NULL WHERE id='room-d06';
UPDATE room_options SET refund_policy='non_refundable',deposit_refundable=0 WHERE id='room-d08';
INSERT INTO room_amenities(room_id,amenity,status,access_type,evidence_basis) VALUES
('room-d01','fridge','included','shared','demo'),('room-d05','fridge','included','shared','demo'),('room-d06','fridge','included','private','demo');
INSERT INTO field_evidence(id,entity_table,entity_id,field_name,basis,checked_at,notes)
SELECT 'v1-demo-'||id,'room_options',id,'submission_fields','demo','2026-11-29','Synthetic demonstration rules and refund scenarios; not an actual offer.' FROM room_options WHERE rent_basis='demo';
