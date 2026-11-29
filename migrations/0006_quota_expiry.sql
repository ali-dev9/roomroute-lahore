-- Mixed quota durations need a common epoch expiry, not incomparable window counters.
ALTER TABLE rate_limits ADD COLUMN expires_at INTEGER NOT NULL DEFAULT 0 CHECK(expires_at>=0);
CREATE INDEX quota_epoch_expiry ON rate_limits(expires_at);
