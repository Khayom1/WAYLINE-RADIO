ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

UPDATE announcements
SET published_at = COALESCE(scheduled_at, created_at)
WHERE published_at IS NULL
  AND status IN ('approved', 'scheduled', 'published');

CREATE INDEX IF NOT EXISTS idx_announcements_public_feed
  ON announcements(company_id, (COALESCE(scheduled_at, published_at, created_at)) DESC)
  WHERE status IN ('approved', 'scheduled', 'published');
