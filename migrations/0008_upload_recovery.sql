-- Durable intent records let cleanup recover private assets after a process/network failure.
CREATE TABLE upload_jobs (
 id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES submission_sessions(id),
 provider_asset_id TEXT NOT NULL UNIQUE, sort_order INTEGER NOT NULL CHECK(sort_order BETWEEN 0 AND 3),
 expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL,
 UNIQUE(session_id,sort_order)
);
CREATE INDEX upload_job_expiry ON upload_jobs(expires_at);
CREATE TRIGGER staged_session_open BEFORE INSERT ON staged_photos WHEN NOT EXISTS(
 SELECT 1 FROM submission_sessions WHERE id=NEW.session_id AND submission_id IS NULL AND expires_at>CAST(strftime('%s','now') AS INTEGER)*1000
) BEGIN SELECT RAISE(ABORT,'Upload session is no longer open'); END;
