ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS priority SMALLINT NOT NULL DEFAULT 0
  CHECK (priority BETWEEN 0 AND 5);

CREATE INDEX IF NOT EXISTS idx_announcements_priority_due
  ON announcements(company_id, priority DESC, COALESCE(scheduled_at,published_at,created_at))
  WHERE status IN ('approved','scheduled','published');
