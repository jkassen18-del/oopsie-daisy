CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios')),
  threshold_override INTEGER CHECK (threshold_override IS NULL OR (threshold_override BETWEEN 1 AND 20)),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_devices_enabled ON devices(enabled);

-- A durable unique claim supplements KV's eventually-consistent reads so a webhook/cron race
-- cannot send the same incident to the same device twice.
CREATE TABLE IF NOT EXISTS alert_claims (
  claim_key TEXT PRIMARY KEY NOT NULL,
  incident_id TEXT NOT NULL,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent')),
  claimed_at TEXT NOT NULL,
  sent_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_alert_claims_claimed_at ON alert_claims(claimed_at);

CREATE TABLE IF NOT EXISTS push_receipts (
  ticket_id TEXT PRIMARY KEY NOT NULL,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_push_receipts_created_at ON push_receipts(created_at);
