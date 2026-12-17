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
is_rds boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rds_superuser');
    cron_database text := current_setting('cron.database_name', true);
    sched record;
    existing_job_id bigint;
    existing_owner text;
    job_id bigint;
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

FOR sched IN
SELECT * FROM (VALUES
                   ('refresh_rsts_materialized_views',
                    '*/5 * * * *',
                    $sql$
                        REFRESH MATERIALIZED VIEW CONCURRENTLY rst.recreation_resource_access_count_view;
REFRESH MATERIALIZED VIEW CONCURRENTLY rst.recreation_resource_district_count_view;
                REFRESH MATERIALIZED VIEW CONCURRENTLY rst.recreation_resource_type_count_view;
                REFRESH MATERIALIZED VIEW CONCURRENTLY rst.recreation_resource_search_view;
             $sql$),
            -- Keep BCGW refreshes independent so they cannot extend the RST job.
            ('refresh_bcgw_materialized_views',
             '*/5 * * * *',
             $sql$
                REFRESH MATERIALIZED VIEW CONCURRENTLY bcgw.resource_details_and_closures;
                REFRESH MATERIALIZED VIEW CONCURRENTLY bcgw.recreation_map_features;
             $sql$)
        ) AS t(jobname, schedule, command)
    LOOP
        existing_job_id := NULL;
        existing_owner := NULL;

        -- Prefer a job we own if several roles have one with this name.
SELECT cj.jobid, cj.username
INTO existing_job_id, existing_owner
FROM cron.job AS cj
WHERE cj.jobname = sched.jobname
ORDER BY (cj.username = current_user) DESC
    LIMIT 1;

IF existing_job_id IS NULL OR existing_owner = current_user THEN
            -- New job, or one we own: schedule() creates or updates by name.
            job_id := cron.schedule(sched.jobname, sched.schedule, sched.command);
ELSE
            -- Job owned by another role: schedule() would create a duplicate,
            -- so update the existing one in place instead.
            job_id := existing_job_id;
BEGIN
                PERFORM cron.alter_job(job_id,
                                       schedule := sched.schedule,
                                       command := sched.command,
                                       active := true);
EXCEPTION WHEN insufficient_privilege OR undefined_function THEN
                RAISE WARNING 'Could not update job % (owned by %): %. Update it manually or run the migration as its owner.',
                    sched.jobname, existing_owner, SQLERRM;
END;
CONTINUE;
END IF;

        -- If our own job was inactive, try to re-activate it; warn if not allowed.
        IF EXISTS (SELECT 1 FROM cron.job AS cj WHERE cj.jobid = job_id AND NOT cj.active) THEN
BEGIN
                PERFORM cron.alter_job(job_id, active := true);
EXCEPTION WHEN insufficient_privilege OR undefined_function THEN
                RAISE WARNING 'Job % is inactive and could not be re-activated: %', sched.jobname, SQLERRM;
END;
END IF;
END LOOP;
END;
$$;
