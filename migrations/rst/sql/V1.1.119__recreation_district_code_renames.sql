-- Rename Kootenay Boundary (RDKB) to West Kootenay (RDWK).
-- Insert/update target code first, then repoint resources before archiving old code.
insert into rst.recreation_district_code (district_code, description, is_archived)
values ('RDWK', 'West Kootenay', false)
on conflict (district_code)
do update set
  description = excluded.description,
  is_archived = false;

update rst.recreation_resource
set district_code = 'RDWK'
where district_code = 'RDKB';

update rst.recreation_district_code
set is_archived = true
where district_code = 'RDKB';

-- Keep code RDBO and update only the display name.
update rst.recreation_district_code
set description = 'South Okanagan – Boundary'
where district_code = 'RDBO';

do $$
begin
  if to_regclass('rst.recreation_resource_district_count_view') is not null then
    refresh materialized view rst.recreation_resource_district_count_view;
  end if;
end $$;
