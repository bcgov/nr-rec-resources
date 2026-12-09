select
rmf.rec_resource_id,
array_agg(public.st_asgeojson(rmfg.geometry)) as spatial_feature_geometry,
       public.st_asgeojson(rsp.geometry)             as site_point_geometry
from
rst.recreation_map_feature rmf
         inner join rst.recreation_map_feature_geom rmfg using (rmf_skey)
         inner join rst.recreation_resource rr on rmf.rec_resource_id = rr.rec_resource_id
         left join rst.recreation_site_point rsp on rmf.rec_resource_id = rsp.rec_resource_id
where rmf.rec_resource_id = any ($1::text[])
  and rmf.current_ind = 'Y'
  and rmf.amend_status_code = 'APP'
  and rr.rec_status_code = 'HI'
  and rmf.retirement_date is null
group by rmf.rec_resource_id, rsp.geometry;
