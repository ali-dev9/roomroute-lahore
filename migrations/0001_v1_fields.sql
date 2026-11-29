-- Additive upgrade only. Never includes the baseline schema or seed.
ALTER TABLE properties ADD COLUMN property_type TEXT NOT NULL DEFAULT 'unknown' CHECK(property_type IN ('hostel','shared_house','rental_room','unknown'));
ALTER TABLE properties ADD COLUMN description TEXT;
ALTER TABLE properties ADD COLUMN landmark TEXT;
ALTER TABLE properties ADD COLUMN updated_at TEXT;
ALTER TABLE properties ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0);
ALTER TABLE properties ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0 CHECK(is_hidden IN (0,1));
ALTER TABLE room_options ADD COLUMN room_type TEXT NOT NULL DEFAULT 'unknown' CHECK(room_type IN ('shared','private','studio','unknown'));
ALTER TABLE room_options ADD COLUMN description TEXT;
ALTER TABLE room_options ADD COLUMN min_stay_months INTEGER CHECK(min_stay_months>=1);
ALTER TABLE room_options ADD COLUMN refund_policy TEXT NOT NULL DEFAULT 'unknown' CHECK(refund_policy IN ('refundable','partial','non_refundable','unknown'));
ALTER TABLE room_options ADD COLUMN entry_hours TEXT;
ALTER TABLE room_options ADD COLUMN visitor_policy TEXT;
ALTER TABLE room_options ADD COLUMN notice_period_days INTEGER CHECK(notice_period_days>=0);
ALTER TABLE room_options ADD COLUMN updated_at TEXT;
UPDATE room_options SET refund_policy=CASE deposit_refundable WHEN 1 THEN 'refundable' WHEN 0 THEN 'non_refundable' ELSE 'unknown' END;
ALTER TABLE charges ADD COLUMN payer TEXT NOT NULL DEFAULT 'unknown' CHECK(payer IN ('owner','resident','shared_residents','unknown'));
ALTER TABLE charges ADD COLUMN estimate_monthly_pkr INTEGER CHECK(estimate_monthly_pkr>=0);
ALTER TABLE charges ADD COLUMN estimate_basis TEXT CHECK(estimate_basis IN ('published','owner_reported','admin_checked','demo','unknown'));
ALTER TABLE charges ADD COLUMN estimate_checked_at TEXT;
ALTER TABLE charges ADD COLUMN applies_when TEXT NOT NULL DEFAULT 'unknown' CHECK(applies_when IN ('always','on_selection','unknown'));
ALTER TABLE charges ADD COLUMN billing_scope TEXT NOT NULL DEFAULT 'unknown' CHECK(billing_scope IN ('service','base_electricity','ac_only','total_electricity','unknown'));
ALTER TABLE property_contacts ADD COLUMN role TEXT CHECK(role IN ('owner','manager','caretaker','other'));
ALTER TABLE property_contacts ADD COLUMN preferred_method TEXT CHECK(preferred_method IN ('phone','whatsapp','either'));
ALTER TABLE property_contacts ADD COLUMN contact_hours TEXT;
ALTER TABLE property_contacts ADD COLUMN consent_recorded_at TEXT;
ALTER TABLE property_contacts ADD COLUMN updated_at TEXT;
ALTER TABLE property_photos ADD COLUMN provider_asset_id TEXT;
ALTER TABLE property_photos ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0 CHECK(sort_order BETWEEN 0 AND 3);
ALTER TABLE property_photos ADD COLUMN category TEXT CHECK(category IN ('cover','room','shared_area','other'));
ALTER TABLE property_photos ADD COLUMN room_id TEXT REFERENCES room_options(id);
ALTER TABLE property_photos ADD COLUMN width INTEGER CHECK(width>0);
ALTER TABLE property_photos ADD COLUMN height INTEGER CHECK(height>0);
ALTER TABLE property_photos ADD COLUMN byte_size INTEGER CHECK(byte_size>0 AND byte_size<=5242880);
ALTER TABLE property_photos ADD COLUMN mime_type TEXT CHECK(mime_type IN ('image/jpeg','image/png','image/webp'));
ALTER TABLE property_photos ADD COLUMN created_at TEXT;
ALTER TABLE owner_submissions ADD COLUMN reviewed_by TEXT;
ALTER TABLE owner_submissions ADD COLUMN updated_at TEXT;
CREATE UNIQUE INDEX unique_photo_asset ON property_photos(provider_asset_id) WHERE provider_asset_id IS NOT NULL;
CREATE INDEX visible_properties ON properties(is_hidden,listing_status,gender_policy);
CREATE TABLE room_amenities (
  room_id TEXT NOT NULL REFERENCES room_options(id) ON DELETE CASCADE,
  amenity TEXT NOT NULL CHECK(amenity IN ('ac','water_cooler','fridge','wifi','backup_power','security','attached_bath','geyser','transport','cctv')),
  status TEXT NOT NULL CHECK(status IN ('included','extra','unavailable','unknown')),
  access_type TEXT NOT NULL DEFAULT 'unknown' CHECK(access_type IN ('shared','private','unknown')),
  evidence_basis TEXT NOT NULL CHECK(evidence_basis IN ('published','demo','unknown')),
  PRIMARY KEY(room_id,amenity)
);
CREATE TRIGGER photo_room_property_insert BEFORE INSERT ON property_photos WHEN NEW.room_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM room_options WHERE id=NEW.room_id AND property_id=NEW.property_id) BEGIN SELECT RAISE(ABORT,'Photo room must belong to property'); END;
CREATE TRIGGER photo_room_property_update BEFORE UPDATE ON property_photos WHEN NEW.room_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM room_options WHERE id=NEW.room_id AND property_id=NEW.property_id) BEGIN SELECT RAISE(ABORT,'Photo room must belong to property'); END;
CREATE TRIGGER refund_consistency_insert BEFORE INSERT ON room_options WHEN (NEW.refund_policy='partial' AND NEW.deposit_refundable IS NOT NULL) OR (NEW.refund_policy='refundable' AND NEW.deposit_refundable IS NOT 1) OR (NEW.refund_policy='non_refundable' AND NEW.deposit_refundable IS NOT 0) BEGIN SELECT RAISE(ABORT,'Inconsistent refund policy'); END;
CREATE TRIGGER refund_consistency_update BEFORE UPDATE OF refund_policy,deposit_refundable ON room_options WHEN (NEW.refund_policy='partial' AND NEW.deposit_refundable IS NOT NULL) OR (NEW.refund_policy='refundable' AND NEW.deposit_refundable IS NOT 1) OR (NEW.refund_policy='non_refundable' AND NEW.deposit_refundable IS NOT 0) BEGIN SELECT RAISE(ABORT,'Inconsistent refund policy'); END;
