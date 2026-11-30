-- REVIEW REQUIRED before remote application. Rehearse locally only.
-- Rename only known fictional examples; keep every original ID and real hostel row.
UPDATE properties SET name=CASE id
 WHEN 'demo-d01' THEN 'Cedar Lane Residence'
 WHEN 'demo-d02' THEN 'Canal Grove House'
 WHEN 'demo-d03' THEN 'Juniper Court'
 WHEN 'demo-d04' THEN 'Maple Courtyard'
 WHEN 'demo-d05' THEN 'Willow Study House'
 WHEN 'demo-d06' THEN 'Rosewood Residence'
 WHEN 'demo-d07' THEN 'Magnolia House'
 WHEN 'demo-d08' THEN 'Olive Garden Rooms'
 END
WHERE listing_status='demo' AND id IN ('demo-d01','demo-d02','demo-d03','demo-d04','demo-d05','demo-d06','demo-d07','demo-d08');
UPDATE room_options SET label=CASE id
 WHEN 'room-d01' THEN 'Courtyard Twin Room'
 WHEN 'room-d02' THEN 'Canal View Single Room'
 WHEN 'room-d03' THEN 'Garden Twin Room'
 WHEN 'room-d04' THEN 'Upper Floor Single Room'
 WHEN 'room-d05' THEN 'Study Wing Shared Room'
 WHEN 'room-d06' THEN 'Rosewood Private Room'
 WHEN 'room-d07' THEN 'Magnolia Twin Room'
 WHEN 'room-d08' THEN 'Olive Studio Room'
 END
WHERE id IN ('room-d01','room-d02','room-d03','room-d04','room-d05','room-d06','room-d07','room-d08')
 AND property_id IN (SELECT id FROM properties WHERE listing_status='demo' AND id IN ('demo-d01','demo-d02','demo-d03','demo-d04','demo-d05','demo-d06','demo-d07','demo-d08'));
-- Legacy provenance is unknown, never inferred to be an actual property photograph.
ALTER TABLE property_photos ADD COLUMN image_origin TEXT NOT NULL DEFAULT 'unknown'
 CHECK(image_origin IN ('unknown','owner_supplied','gemini_ai'));
ALTER TABLE staged_photos ADD COLUMN image_origin TEXT NOT NULL DEFAULT 'unknown'
 CHECK(image_origin IN ('unknown','owner_supplied','gemini_ai'));
CREATE TRIGGER reviewed_photo_origin_insert BEFORE INSERT ON property_photos
 WHEN NEW.status='approved' AND NEW.image_origin='unknown'
 BEGIN SELECT RAISE(ABORT,'Approved photo needs reviewed image origin'); END;
CREATE TRIGGER reviewed_photo_origin_update BEFORE UPDATE OF status,image_origin ON property_photos
 WHEN NEW.status='approved' AND NEW.image_origin='unknown'
 BEGIN SELECT RAISE(ABORT,'Approved photo needs reviewed image origin'); END;
