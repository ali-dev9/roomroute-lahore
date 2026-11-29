CREATE TABLE field_evidence (
  id TEXT PRIMARY KEY, entity_table TEXT NOT NULL CHECK(entity_table IN ('properties','room_options','charges','room_amenities','property_contacts','property_photos')),
  entity_id TEXT NOT NULL, field_name TEXT NOT NULL CHECK(field_name IN ('property_type','description','landmark','accepts_students','accepts_professionals','min_stay_months','room_type','refund_policy','entry_hours','visitor_policy','notice_period_days','payer','estimate_monthly_pkr','applies_when','billing_scope','access_type','contact','photos','submission_fields')),
  basis TEXT NOT NULL CHECK(basis IN ('published','owner_reported','admin_checked','demo','unknown')), source_url TEXT, checked_at TEXT, notes TEXT,
  UNIQUE(entity_table,entity_id,field_name)
);
CREATE TRIGGER evidence_entity_exists BEFORE INSERT ON field_evidence WHEN NOT (
 (NEW.entity_table='properties' AND EXISTS(SELECT 1 FROM properties WHERE id=NEW.entity_id)) OR
 (NEW.entity_table='room_options' AND EXISTS(SELECT 1 FROM room_options WHERE id=NEW.entity_id)) OR
 (NEW.entity_table='charges' AND EXISTS(SELECT 1 FROM charges WHERE id=NEW.entity_id)) OR
 (NEW.entity_table='room_amenities' AND EXISTS(SELECT 1 FROM room_amenities WHERE room_id=NEW.entity_id)) OR
 (NEW.entity_table='property_contacts' AND EXISTS(SELECT 1 FROM property_contacts WHERE id=NEW.entity_id)) OR
 (NEW.entity_table='property_photos' AND EXISTS(SELECT 1 FROM property_photos WHERE id=NEW.entity_id))
) BEGIN SELECT RAISE(ABORT,'Evidence entity missing'); END;
CREATE TABLE admin_audit (
 id TEXT PRIMARY KEY, submission_id TEXT REFERENCES owner_submissions(id), property_id TEXT NOT NULL REFERENCES properties(id),
 actor_subject TEXT NOT NULL, action TEXT NOT NULL CHECK(action IN ('approve','reject','hide','unhide','verify_pin')),
 reason TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, before_revision INTEGER NOT NULL, after_revision INTEGER NOT NULL CHECK(after_revision=before_revision+1)
);
CREATE TABLE submission_sessions (
 id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL,
 request_hash TEXT, submission_id TEXT UNIQUE REFERENCES owner_submissions(id),
 CHECK((request_hash IS NULL)=(submission_id IS NULL))
);
CREATE TABLE staged_photos (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES submission_sessions(id), provider_asset_id TEXT NOT NULL UNIQUE,
 mime_type TEXT NOT NULL CHECK(mime_type IN ('image/jpeg','image/png','image/webp')),
 byte_size INTEGER NOT NULL CHECK(byte_size>0 AND byte_size<=5242880), width INTEGER NOT NULL CHECK(width>0), height INTEGER NOT NULL CHECK(height>0 AND width*height<=20000000),
 category TEXT NOT NULL CHECK(category IN ('cover','room','shared_area','other')), sort_order INTEGER NOT NULL CHECK(sort_order BETWEEN 0 AND 3),
 status TEXT NOT NULL DEFAULT 'staged' CHECK(status IN ('staged','attached','deleted')), created_at INTEGER NOT NULL,
 UNIQUE(session_id,sort_order)
);
CREATE UNIQUE INDEX one_staged_cover ON staged_photos(session_id) WHERE category='cover' AND status!='deleted';
CREATE INDEX session_expiry ON submission_sessions(expires_at);
CREATE INDEX staged_session ON staged_photos(session_id,status);
CREATE TABLE rate_limits (bucket TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL CHECK(count>=0));
CREATE INDEX quota_expiry ON rate_limits(window);
CREATE TABLE route_cache (cache_key TEXT PRIMARY KEY, payload TEXT NOT NULL, expires_at INTEGER NOT NULL);
-- Do not persist personal destination coordinates. Route cache keys are hashes.
CREATE INDEX route_expiry ON route_cache(expires_at);
