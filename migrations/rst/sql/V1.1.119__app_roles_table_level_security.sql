-- Enforce table-level access split between public and admin application users.
--
-- This migration assumes the login roles are provisioned by Terraform:
--   - public_app
--   - admin_app
--
-- Flyway (schema owner) remains the privileged migration user.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'public_app') THEN
    RAISE EXCEPTION 'Missing required role: public_app. Apply database Terraform first.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'admin_app') THEN
    RAISE EXCEPTION 'Missing required role: admin_app. Apply database Terraform first.';
  END IF;
END $$;

-- Start from deny-by-default for both app roles.
REVOKE ALL ON SCHEMA rst FROM public_app, admin_app;
REVOKE ALL ON ALL TABLES IN SCHEMA rst FROM public_app, admin_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA rst FROM public_app, admin_app;

-- Public app: read-only access to rst with explicit revokes for restricted/admin-managed data.
GRANT USAGE ON SCHEMA rst TO public_app;
GRANT SELECT ON ALL TABLES IN SCHEMA rst TO public_app;

REVOKE ALL ON TABLE rst.recreation_spatial_submission FROM public_app;
REVOKE ALL ON TABLE rst.recreation_spatial_submission_map_feature FROM public_app;
REVOKE ALL ON TABLE rst.recreation_exhibit_a_doc FROM public_app;
REVOKE ALL ON TABLE rst.recreation_establishment_order_docs FROM public_app;
REVOKE ALL ON TABLE rst.recreation_image_consent_form FROM public_app;
REVOKE ALL ON TABLE rst.recreation_resource_note FROM public_app;
REVOKE ALL ON TABLE rst.recreation_asset FROM public_app;
REVOKE ALL ON TABLE rst.recreation_asset_geom FROM public_app;
REVOKE ALL ON TABLE rst.recreation_asset_repair FROM public_app;

-- Admin app: read/write on rst tables and sequence usage.
GRANT USAGE ON SCHEMA rst TO admin_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA rst TO admin_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA rst TO admin_app;

-- Admin schema is admin-only.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'admin') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA admin FROM public_app';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA admin FROM public_app';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA admin FROM public_app';

    EXECUTE 'GRANT USAGE ON SCHEMA admin TO admin_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA admin TO admin_app';
    EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA admin TO admin_app';
  END IF;
END $$;

-- BCGW schema is consumed by admin export/read endpoints.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'bcgw') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA bcgw FROM public_app';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA bcgw FROM public_app';

    EXECUTE 'GRANT USAGE ON SCHEMA bcgw TO admin_app';
    EXECUTE 'GRANT SELECT ON ALL TABLES IN SCHEMA bcgw TO admin_app';

    -- Admin export job refreshes these materialized views.
    EXECUTE 'ALTER MATERIALIZED VIEW IF EXISTS bcgw.resource_details_and_closures OWNER TO admin_app';
    EXECUTE 'ALTER MATERIALIZED VIEW IF EXISTS bcgw.recreation_map_features OWNER TO admin_app';
  END IF;
END $$;

-- Default privileges for future migration-created objects.
-- Public app is intentionally not granted default SELECT on new objects; grants are explicit.
ALTER DEFAULT PRIVILEGES IN SCHEMA rst
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO admin_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA rst
  GRANT USAGE, SELECT ON SEQUENCES TO admin_app;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'admin') THEN
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA admin GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO admin_app';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA admin GRANT USAGE, SELECT ON SEQUENCES TO admin_app';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'bcgw') THEN
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA bcgw GRANT SELECT ON TABLES TO admin_app';
  END IF;
END $$;

