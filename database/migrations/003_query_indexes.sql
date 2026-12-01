-- Cover the ordering and queue filters used by the API and background workers.
-- Partial indexes keep inactive records out of the hot paths.

CREATE INDEX IF NOT EXISTS idx_tracks_company_active_created
  ON tracks(company_id, created_at DESC)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_sources_enabled_created
  ON information_sources(created_at)
  WHERE is_enabled = true;

CREATE INDEX IF NOT EXISTS idx_sources_company_created
  ON information_sources(company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_information_items_company_created
  ON information_items(company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_information_items_approved_created
  ON information_items(created_at)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_announcements_company_created
  ON announcements(company_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_announcements_public_schedule
  ON announcements((COALESCE(scheduled_at, created_at)) DESC)
  WHERE status IN ('approved', 'scheduled', 'published');

CREATE INDEX IF NOT EXISTS idx_announcements_approved_created
  ON announcements(created_at)
  WHERE status = 'approved';
