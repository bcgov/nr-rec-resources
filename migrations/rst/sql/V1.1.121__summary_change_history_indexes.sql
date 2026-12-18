-- Support incremental summary lookups, including related rows that were deleted.
CREATE INDEX IF NOT EXISTS recreation_status_history_summary_change_idx
    ON rst.recreation_status_history (rec_resource_id, upper(sys_period));
CREATE INDEX IF NOT EXISTS recreation_site_point_history_summary_change_idx
    ON rst.recreation_site_point_history (rec_resource_id, upper(sys_period));
CREATE INDEX IF NOT EXISTS natural_resource_org_unit_history_summary_change_idx
    ON rst.natural_resource_org_unit_history (rec_resource_id, upper(sys_period));
CREATE INDEX IF NOT EXISTS recreation_map_feature_history_summary_change_idx
    ON rst.recreation_map_feature_history (rec_resource_id, upper(sys_period));
