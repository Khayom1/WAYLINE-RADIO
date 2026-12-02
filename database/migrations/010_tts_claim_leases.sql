ALTER TABLE information_items
  ADD COLUMN IF NOT EXISTS tts_claim_token UUID,
  ADD COLUMN IF NOT EXISTS tts_claimed_at TIMESTAMPTZ;

ALTER TABLE announcements
  ADD COLUMN IF NOT EXISTS tts_claim_token UUID,
  ADD COLUMN IF NOT EXISTS tts_claimed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_information_items_tts_claimed_at
  ON information_items(tts_claimed_at)
  WHERE tts_claim_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_announcements_tts_claimed_at
  ON announcements(tts_claimed_at)
  WHERE tts_claim_token IS NOT NULL;
