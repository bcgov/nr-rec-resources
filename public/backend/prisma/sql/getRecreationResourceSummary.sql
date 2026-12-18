-- @param {Int} $1:limit
-- @param {Int} $2:offset
-- @param {DateTime} $3:changedSince?
select
rr.rec_resource_id,
rr.name,
rr.closest_community,
rr.display_on_public_site,
  nrou.org_unit_name as natural_resource_district,
rdc.district_code,
rdc.description as district_description,
rtv.rec_resource_type_code,
  rtv.description as rec_resource_type_description,
  rs.status_code,
  rsc.description as status_description,
  rs.comment as closure_comment,
  rs.comment_date as comment_date,
  public.st_asgeojson(rsp.geometry)::text as site_point_geometry,
  count(*) over()::int as total_count
from rst.recreation_resource rr
  inner join rst.recreation_resource_type_view_admin rtv
    on rr.rec_resource_id = rtv.rec_resource_id
    and rtv.rec_resource_type_code is not null
  left join rst.natural_resource_org_unit nrou
    on rr.rec_resource_id = nrou.rec_resource_id
  left join rst.recreation_district_code rdc
    on rr.district_code = rdc.district_code
  left join rst.recreation_status rs
    on rr.rec_resource_id = rs.rec_resource_id
  left join rst.recreation_status_code rsc
    on rs.status_code = rsc.status_code
  left join rst.recreation_site_point rsp
    on rr.rec_resource_id = rsp.rec_resource_id
  left join rst.recreation_resource_type_code rrtc
    on rtv.rec_resource_type_code = rrtc.rec_resource_type_code
where $3::timestamptz is null
   or greatest(
        rr.created_at at time zone 'UTC', rr.updated_at at time zone 'UTC', lower(rr.sys_period),
        lower(rs.sys_period), lower(rsc.sys_period), lower(rdc.sys_period),
        lower(rsp.sys_period), lower(nrou.sys_period), lower(rrtc.sys_period)
      ) >= $3::timestamptz
   or exists (
        select 1 from rst.recreation_map_feature rmf
        where rmf.rec_resource_id = rr.rec_resource_id and lower(rmf.sys_period) >= $3::timestamptz
      )
   or exists (
        select 1 from rst.recreation_status_history h
        where h.rec_resource_id = rr.rec_resource_id and upper(h.sys_period) >= $3::timestamptz
      )
   or exists (
        select 1 from rst.recreation_site_point_history h
        where h.rec_resource_id = rr.rec_resource_id and upper(h.sys_period) >= $3::timestamptz
      )
   or exists (
        select 1 from rst.natural_resource_org_unit_history h
        where h.rec_resource_id = rr.rec_resource_id and upper(h.sys_period) >= $3::timestamptz
      )
   or exists (
        select 1 from rst.recreation_map_feature_history h
        where h.rec_resource_id = rr.rec_resource_id and upper(h.sys_period) >= $3::timestamptz
      )
order by rr.rec_resource_id asc
limit $1
offset $2;
