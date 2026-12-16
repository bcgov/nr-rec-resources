-- Restore the RST-owned schedule independently of the retired FTA migrations.
-- Older migrations have skipped this setup
-- Concurrent refreshes need unique indexes covering all rows of each view.
CREATE UNIQUE INDEX IF NOT EXISTS recreation_resource_access_count_view_refresh_uidx
    ON rst.recreation_resource_access_count_view (access_code, access_description);
CREATE UNIQUE INDEX IF NOT EXISTS recreation_resource_district_count_view_refresh_uidx
    ON rst.recreation_resource_district_count_view (district_code);
CREATE UNIQUE INDEX IF NOT EXISTS recreation_resource_type_count_view_refresh_uidx
    ON rst.recreation_resource_type_count_view (rec_resource_type_code, description);
CREATE UNIQUE INDEX IF NOT EXISTS recreation_resource_search_view_refresh_uidx
    ON rst.recreation_resource_search_view (rec_resource_id);

DO $$
DECLARE
    refresh_job_id bigint;
    bcgw_refresh_job_id bigint;
    is_rds boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rds_superuser');
    cron_database text := current_setting('cron.database_name', true);
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron')
       OR cron_database IS NULL THEN
        IF is_rds THEN
            RAISE EXCEPTION 'pg_cron is unavailable or not preloaded; apply the Aurora parameter group and reboot before deploying';
        END IF;
        RAISE NOTICE 'pg_cron is unavailable or not preloaded; skipping optional local refresh schedule';
        RETURN;
    END IF;

    IF cron_database <> current_database() THEN
        RAISE EXCEPTION 'cron.database_name is %, but migration is running in %', cron_database, current_database();
    END IF;


    CREATE EXTENSION IF NOT EXISTS pg_cron;

    -- Named jobs are scoped to their owner. Avoid creating a second visible job
    -- when the original schedule belongs to another role.
    IF EXISTS (
        SELECT 1 FROM cron.job
        WHERE jobname IN ('refresh_rsts_materialized_views', 'refresh_bcgw_materialized_views')
          AND username <> current_user
    ) THEN
        RAISE EXCEPTION 'A materialized view refresh job belongs to another role; reconcile its ownership before deploying';
    END IF;

    SELECT cron.schedule(
        'refresh_rsts_materialized_views',
        '*/5 * * * *',
        $sql$
            REFRESH MATERIALIZED VIEW CONCURRENTLY rst.recreation_resource_access_count_view;
            REFRESH MATERIALIZED VIEW CONCURRENTLY rst.recreation_resource_district_count_view;
            REFRESH MATERIALIZED VIEW CONCURRENTLY rst.recreation_resource_type_count_view;
            REFRESH MATERIALIZED VIEW CONCURRENTLY rst.recreation_resource_search_view;
        $sql$
    ) INTO refresh_job_id;

    -- Keep BCGW refreshes independent so they cannot extend the RST job.
    SELECT cron.schedule(
        'refresh_bcgw_materialized_views',
        '*/5 * * * *',
        $sql$
            REFRESH MATERIALIZED VIEW CONCURRENTLY bcgw.resource_details_and_closures;
            REFRESH MATERIALIZED VIEW CONCURRENTLY bcgw.recreation_map_features;
        $sql$
    ) INTO bcgw_refresh_job_id;

    PERFORM cron.alter_job(refresh_job_id, active := true);
    PERFORM cron.alter_job(bcgw_refresh_job_id, active := true);
END;
$$;
