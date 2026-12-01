CREATE TABLE IF NOT EXISTS station_listen_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  station_id UUID NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE INDEX IF NOT EXISTS idx_station_listen_sessions_station_started
  ON station_listen_sessions(station_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_station_listen_sessions_open
  ON station_listen_sessions(station_id, started_at DESC)
  WHERE ended_at IS NULL;
