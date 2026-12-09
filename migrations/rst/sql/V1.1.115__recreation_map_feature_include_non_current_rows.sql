-- Allow loading all map-feature history rows (current_ind = 'Y' and 'N').
-- V1.1.110 introduced a partial unique index that still enforces uniqueness
-- for current rows per (rec_resource_id, section_id), which blocks some
-- historical backfills/upserts when all records are imported.
DROP INDEX IF EXISTS rst.uq_rmf_current_section;

-- Keep an index for common section lookups without enforcing uniqueness.
CREATE INDEX IF NOT EXISTS idx_rmf_rec_resource_section_current
  ON rst.recreation_map_feature (rec_resource_id, section_id, current_ind)
  WHERE section_id IS NOT NULL;
