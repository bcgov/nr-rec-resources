ALTER TABLE rst.recreation_resource
ADD recreation_resource_type character varying(3) COLLATE pg_catalog."default";
ALTER TABLE rst.recreation_resource
ADD CONSTRAINT recreation_resource_recreation_resource_type_fkey FOREIGN KEY (recreation_resource_type)
        REFERENCES rst.recreation_resource_type_code (rec_resource_type_code) MATCH SIMPLE
        ON UPDATE NO ACTION
        ON DELETE NO ACTION;


WITH latest_feature AS (
    SELECT DISTINCT ON (rec_resource_id)
        rec_resource_id,
        recreation_resource_type,
        updated_at,
        rmf_skey
    FROM rst.recreation_map_feature
    WHERE current_ind = 'Y'
      AND rec_resource_id IS NOT NULL
      AND recreation_resource_type IS NOT NULL
      AND retirement_date IS NULL
    ORDER BY
        rec_resource_id,
        updated_at DESC NULLS LAST,
        created_at DESC NULLS LAST,
        rmf_skey DESC
)
UPDATE rst.recreation_resource AS rr
SET
    recreation_resource_type = lf.recreation_resource_type
FROM latest_feature AS lf
WHERE rr.rec_resource_id = lf.rec_resource_id
  AND rr.recreation_resource_type IS DISTINCT FROM lf.recreation_resource_type;
