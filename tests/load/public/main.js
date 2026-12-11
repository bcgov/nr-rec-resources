import exec from 'k6/execution';
import http from 'k6/http';
// eslint-disable-next-line
import checkStatus from '../utils/checkStatus.js';

// Count 200 and 201 as successful so http_req_failed matches the checks
// (the geometry POST returns 201).
http.setResponseCallback(http.expectedStatuses(200, 201));

const parseCsv = (value, fallback) =>
  value
    ? value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    : fallback;

// Set BUST_CACHE=true to add a unique query param + no-cache header so
// requests reach the origin instead of being served from CloudFront.
const BUST = __ENV.BUST_CACHE === 'true';

const stages = [
  { duration: '5m', target: 25 }, // simulate ramp-up of traffic from 1 to 25 users over 5 minutes.
  { duration: '3m', target: 50 }, // ramp-up to 50 users over 3 minutes (peak hour starts)
  { duration: '10m', target: 50 }, // stay at 50 users for 10 mins (peak hour)
  { duration: '3m', target: 25 }, // ramp-down to 25 users over 3 minutes (peak hour ends)
  { duration: '10m', target: 25 }, // continue at 25 for additional 10 minutes
  { duration: '2m', target: 0 }, // ramp-down to 0 users
];

// Set SMOKE=true for a ~1 minute, 5 VU run to verify the script before the full test.
const SMOKE = __ENV.SMOKE === 'true';
const activeStages = SMOKE
  ? [
      { duration: '30s', target: 5 },
      { duration: '30s', target: 0 },
    ]
  : stages;

const scenarioNames = [
  'recreation-resource-get-id',
  'recreation-resource-search',
  'recreation-resource-search-paginated',
  'recreation-resource-search-filtered',
  'recreation-resource-search-multi-filter',
  'recreation-resource-suggestions',
  'recreation-resource-alphabetical',
  'recreation-resource-summary',
  'recreation-resource-geometry',
  'recreation-resource-site-operator',
  'recreation-resource-search-location',
  'sitemap',
];

const scenarios = {};
scenarioNames.forEach((name) => {
  scenarios[name] = { executor: 'ramping-vus', stages: activeStages };
});

export const options = {
  scenarios,
  thresholds: {
    http_req_duration: ['p(99)<1500'], // 99% of requests must complete below 1.5s
    http_req_failed: ['rate<0.01'], // less than 1% failed requests
    checks: ['rate>0.99'], // more than 99% of checks pass
  },
  // Global request cap. Override with RPS=... ; note that at full VU count
  // this cap, not the backend, may be the limiting factor.
  rps: Number(__ENV.RPS) || 450,
};

// Only IDs confirmed to exist. REC1222 returned 404 on the resource endpoint.
// Supply more with RESOURCE_IDS=REC1,REC2,... (comma separated).
const RESOURCE_IDS = parseCsv(__ENV.RESOURCE_IDS, ['REC204117', 'REC160773']);
const GEOMETRY_IDS_SMALL = parseCsv(__ENV.GEOMETRY_IDS_SMALL, RESOURCE_IDS);
// The previous medium list contained IDs that were never verified. Provide a
// real list via GEOMETRY_IDS_MEDIUM to exercise larger payloads.
const GEOMETRY_IDS_MEDIUM = parseCsv(
  __ENV.GEOMETRY_IDS_MEDIUM,
  GEOMETRY_IDS_SMALL,
);
const SUGGESTION_TERMS = parseCsv(__ENV.SUGGESTION_TERMS, [
  'tofino',
  'camp',
  'lake',
  'trail',
]);
const ALPHABETICAL_LETTERS = parseCsv(__ENV.ALPHABETICAL_LETTERS, [
  'A',
  'B',
  'C',
  '#',
]);
const GEO_POINTS = parseCsv(__ENV.GEO_POINTS, [
  '49.2827,-123.1207',
  '49.1659,-123.9401',
  '50.1163,-122.9574',
]);

const randomFrom = (arr) => arr[Math.floor(Math.random() * arr.length)];

const withBust = (url) =>
  BUST
    ? url +
      (url.includes('?') ? '&' : '?') +
      `_cb=${Date.now()}-${__VU}-${__ITER}`
    : url;

const buildParams = () => ({
  headers: {
    'Content-Type': 'application/json',
    ...(BUST ? { 'Cache-Control': 'no-cache' } : {}),
  },
});

const testGetRoute = (route) => {
  const url = withBust(__ENV.SERVER_HOST + route);
  const res = http.get(url, buildParams());
  checkStatus(res, route, 200);
};

const pickIdsPayload = () =>
  Math.random() < 0.5 ? GEOMETRY_IDS_SMALL : GEOMETRY_IDS_MEDIUM;

const testPostRoute = (route, payload, expected = 200) => {
  // POST responses are not cached by CloudFront by default, so no cache-busting needed.
  const url = __ENV.SERVER_HOST + route;
  const res = http.post(url, JSON.stringify(payload), buildParams());
  checkStatus(res, route, expected);
};

export default function () {
  if (exec.scenario.name === 'recreation-resource-get-id') {
    const resourceId = randomFrom(RESOURCE_IDS);
    testGetRoute(`/v1/recreation-resource/${resourceId}`);
  }
  if (exec.scenario.name === 'recreation-resource-search') {
    testGetRoute('/v1/recreation-resource/search');
  }
  if (exec.scenario.name === 'recreation-resource-search-paginated') {
    testGetRoute('/v1/recreation-resource/search?page=3');
  }
  if (exec.scenario.name === 'recreation-resource-search-filtered') {
    testGetRoute('/v1/recreation-resource/search?filter=tofino');
  }
  if (exec.scenario.name === 'recreation-resource-search-multi-filter') {
    testGetRoute(
      '/v1/recreation-resource/search?page=1&district=RDMH&type=IF&access=R',
    );
  }
  if (exec.scenario.name === 'recreation-resource-suggestions') {
    const term = randomFrom(SUGGESTION_TERMS);
    testGetRoute(`/v1/recreation-resource/suggestions?query=${term}`);
  }
  if (exec.scenario.name === 'recreation-resource-alphabetical') {
    const letter = randomFrom(ALPHABETICAL_LETTERS);
    testGetRoute(`/v1/recreation-resource/alphabetical?letter=${letter}`);
  }
  if (exec.scenario.name === 'recreation-resource-summary') {
    testGetRoute('/v1/recreation-resource/summary?page=1');
  }
  if (exec.scenario.name === 'recreation-resource-geometry') {
    testPostRoute(
      '/v1/recreation-resource/geometry',
      { ids: pickIdsPayload() },
      201,
    );
  }
  if (exec.scenario.name === 'recreation-resource-site-operator') {
    const resourceId = randomFrom(RESOURCE_IDS);
    testGetRoute(`/v1/recreation-resource/${resourceId}/site-operator`);
  }
  if (exec.scenario.name === 'recreation-resource-search-location') {
    const point = randomFrom(GEO_POINTS);
    const [lat, lon] = point.split(',');
    testGetRoute(`/v1/recreation-resource/search?lat=${lat}&lon=${lon}&page=1`);
  }
  if (exec.scenario.name === 'sitemap') {
    testGetRoute('/sitemap.xml');
  }
}
