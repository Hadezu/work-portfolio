-- Optional dedicated storage. Apply to an isolated local D1 database for verification.
-- Kept outside the Work automatic migration directory. Requires a separate rollout decision.
CREATE TABLE IF NOT EXISTS destination_directory_records (
  session_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  lab TEXT NOT NULL,
  report TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, run_id)
);

CREATE INDEX IF NOT EXISTS destination_directory_records_session_lab
  ON destination_directory_records (session_id, lab, created_at);
