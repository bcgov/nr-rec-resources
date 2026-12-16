-- Ensure admin/public type views resolve from current, approved map-feature rows only.
-- (Spatial submission workflows intentionally query recreation_map_feature directly
-- and are not affected by this view.)
create or replace view recreation_resource_type_view_admin as
select rr.rec_resource_id,
       rmf.recreation_resource_type as rec_resource_type_code,
       rrtc.description as description
from rst.recreation_resource rr
         left join (
    select distinct on (rec_resource_id)
        rec_resource_id,
        recreation_resource_type,
        amend_status_date
    from rst.recreation_map_feature
    where current_ind = 'Y'
      and amend_status_code = 'APP'
    order by rec_resource_id,
        amend_status_date desc
) rmf
                   on rr.rec_resource_id = rmf.rec_resource_id
         left join rst.recreation_resource_type_code rrtc
                   on rmf.recreation_resource_type = rrtc.rec_resource_type_code;

comment on view recreation_resource_type_view_admin is
'Provides resource type codes and descriptions for admin interface from current, approved map features only (current_ind = Y and amend_status_code = APP). Historical rows (e.g. for Exhibit A generation) must be queried from recreation_map_feature directly.';

create or replace view recreation_resource_type_view_public as
select rr.rec_resource_id,
       case
           when rr.display_on_public_site = true and rmf.recreation_resource_type = 'RR'
               then 'SIT'
           -- Keep legacy public aliases for trail and interpretive types.
           when rr.display_on_public_site = true and rmf.recreation_resource_type in ('RTR', 'TBL', 'TRB')
               then 'RTE'
           when rr.display_on_public_site = true and rmf.recreation_resource_type = 'IFT'
               then 'IF'
           else rmf.recreation_resource_type
           end as rec_resource_type_code,
       case
           when rrtc.rec_resource_type_code = 'RTE'
               then 'Recreation trail'::varchar(200)
        else rrtc.description
end as description
from rst.recreation_resource rr
left join (
    select distinct on (rec_resource_id)
        rec_resource_id,
        recreation_resource_type,
        amend_status_date
    from rst.recreation_map_feature
    where current_ind = 'Y'
      and amend_status_code = 'APP'
    order by rec_resource_id,
      amend_status_date desc
) rmf
on rr.rec_resource_id = rmf.rec_resource_id
left join rst.recreation_resource_type_code rrtc
on
case
    when rr.display_on_public_site = true and rmf.recreation_resource_type = 'RR'
        then 'SIT'
    when rr.display_on_public_site = true and rmf.recreation_resource_type in ('RTR', 'TBL', 'TRB')
        then 'RTE'
    when rr.display_on_public_site = true and rmf.recreation_resource_type = 'IFT'
        then 'IF'
    else rmf.recreation_resource_type
end = rrtc.rec_resource_type_code;

comment on view recreation_resource_type_view_public is
'Provides resource type codes and descriptions for public site from current, approved map features only (current_ind = Y and amend_status_code = APP). Converts RR to SIT, RTR/TBL/TRB to RTE, and IFT to IF for public display.';

-- Refresh materialized views that depend on the type views.
refresh materialized view rst.recreation_resource_type_count_view;
refresh materialized view rst.recreation_resource_search_view;
