CREATE SCHEMA IF NOT EXISTS admin;

CREATE TABLE admin.saved_search_filter (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idir_username VARCHAR(100) NOT NULL,
  name VARCHAR(100) NOT NULL,
  filters JSONB NOT NULL,
  columns TEXT[] NOT NULL,
  sort VARCHAR(40) NOT NULL DEFAULT 'name:asc',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_saved_search_filter_user_name UNIQUE (idir_username, name)
);

CREATE INDEX idx_saved_search_filter_user_recent
  ON admin.saved_search_filter (idir_username, last_used_at DESC);

CREATE UNIQUE INDEX uq_saved_search_filter_user_default
  ON admin.saved_search_filter (idir_username)
  WHERE is_default = TRUE;
