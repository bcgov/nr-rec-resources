// URI path segment for the BCGW replication endpoints
export const BCGW_PATH = 'bcgw';

// Full mounted path, including the global prefix and URI version. Scopes the
// failure metrics middleware, so it has to match the controller.
export const BCGW_ROUTE_PREFIX = `/api/v1/${BCGW_PATH}`;
