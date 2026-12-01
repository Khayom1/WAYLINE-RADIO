ALTER TABLE information_items
  ADD COLUMN IF NOT EXISTS tts_attempts INTEGER NOT NULL DEFAULT 0 CHECK (tts_attempts >= 0),
  ADD COLUMN IF NOT EXISTS tts_retry_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS tts_last_error TEXT;

ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS tts_attempts INTEGER NOT NULL DEFAULT 0 CHECK (tts_attempts >= 0),
  ADD COLUMN IF NOT EXISTS tts_retry_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS tts_last_error TEXT;

CREATE INDEX IF NOT EXISTS idx_information_items_tts_retry
  ON information_items ((COALESCE(tts_retry_at, created_at)), created_at)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_announcements_tts_retry
  ON announcements ((COALESCE(tts_retry_at, created_at)), created_at)
  WHERE status IN ('approved', 'scheduled');
