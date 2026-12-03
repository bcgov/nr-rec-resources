-- Ensure admin/public type views resolve from active map-feature rows only.
create or replace view recreation_resource_type_view_admin as
select rr.rec_resource_id,
    rmf.recreation_resource_type as rec_resource_type_code,
    rrtc.description as description
from rst.recreation_resource rr
left join (
    select distinct on (rec_resource_id)
        rec_resource_id,
        recreation_resource_type,
        amend_status_date,
        updated_at,
        rmf_skey
    from rst.recreation_map_feature
    where current_ind = 'Y'
      and retirement_date is null
    order by rec_resource_id,
      amend_status_date desc nulls last,
      updated_at desc nulls last,
      rmf_skey desc
) rmf
on rr.rec_resource_id = rmf.rec_resource_id
left join rst.recreation_resource_type_code rrtc
on rmf.recreation_resource_type = rrtc.rec_resource_type_code;

comment on view recreation_resource_type_view_admin is
'Provides resource type codes and descriptions for admin interface from active map features only (current_ind = Y and not retired).';

create or replace view recreation_resource_type_view_public as
select rr.rec_resource_id,
    case
        when rr.display_on_public_site = true and rmf.recreation_resource_type = 'RR'
            then 'SIT'
        else rmf.recreation_resource_type
    end as rec_resource_type_code,
    rrtc.description as description
from rst.recreation_resource rr
left join (
    select distinct on (rec_resource_id)
        rec_resource_id,
        recreation_resource_type,
        amend_status_date,
        updated_at,
        rmf_skey
    from rst.recreation_map_feature
    where current_ind = 'Y'
      and retirement_date is null
    order by rec_resource_id,
      amend_status_date desc nulls last,
      updated_at desc nulls last,
      rmf_skey desc
) rmf
on rr.rec_resource_id = rmf.rec_resource_id
left join rst.recreation_resource_type_code rrtc
on
case
    when rr.display_on_public_site = true and rmf.recreation_resource_type = 'RR'
        then 'SIT'
    else rmf.recreation_resource_type
end = rrtc.rec_resource_type_code;

comment on view recreation_resource_type_view_public is
'Provides resource type codes and descriptions for public site from active map features only. Converts RR to SIT for public display.';

refresh materialized view recreation_resource_type_count_view;
