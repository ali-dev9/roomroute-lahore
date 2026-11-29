CREATE UNIQUE INDEX audit_property_revision ON admin_audit(property_id,after_revision);
CREATE INDEX submission_queue ON owner_submissions(review_status,submitted_at);
CREATE TRIGGER evidence_immutable BEFORE UPDATE ON field_evidence BEGIN SELECT RAISE(ABORT,'Evidence records are immutable; append a superseding field review through controlled maintenance'); END;
