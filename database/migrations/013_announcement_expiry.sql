ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

DO $$
BEGIN
  ALTER TABLE announcements
    ADD CONSTRAINT announcements_expiry_after_schedule
    CHECK (expires_at IS NULL OR scheduled_at IS NULL OR expires_at > scheduled_at);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE INDEX IF NOT EXISTS idx_announcements_expiry_due
  ON announcements(company_id, expires_at)
  WHERE expires_at IS NOT NULL AND status IN ('approved','scheduled','published');
