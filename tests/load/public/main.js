import exec from 'k6/execution';
import http from 'k6/http';
// eslint-disable-next-line
import checkStatus from '../utils/checkStatus.js';

const parseCsv = (value, fallback) =>
  value ? value.split(',').map((v) => v.trim()).filter(Boolean) : fallback;

const stages = [
  { duration: '5m', target: 25 }, // simulate ramp-up of traffic from 1 to 25 users over 5 minutes.
  { duration: '3m', target: 50 }, // ramp-up to 50 users over 3 minutes (peak hour starts)
  { duration: '10m', target: 50 }, // stay at 50 users for 10 mins (peak hour)
  { duration: '3m', target: 25 }, // ramp-down to 25 users over 3 minutes (peak hour ends)
  { duration: '10m', target: 25 }, // continue at 25 for additional 10 minutes
  { duration: '2m', target: 0 }, // ramp-down to 0 users
];

export const options = {
  scenarios: {
    'recreation-resource-get-id': {
      executor: 'ramping-vus',
      stages: stages,
    },
    'recreation-resource-search': {
      executor: 'ramping-vus',
      stages: stages,
    },
    'recreation-resource-search-paginated': {
      executor: 'ramping-vus',
      stages: stages,
    },
    'recreation-resource-search-filtered': {
      executor: 'ramping-vus',
      stages: stages,
    },
    'recreation-resource-search-multi-filter': {
      executor: 'ramping-vus',
      stages: stages,
    },
    'recreation-resource-suggestions': {
      executor: 'ramping-vus',
      stages: stages,
    },
    'recreation-resource-alphabetical': {
      executor: 'ramping-vus',
      stages: stages,
    },
    'recreation-resource-summary': {
      executor: 'ramping-vus',
      stages: stages,
    },
    'recreation-resource-site-operator': {
      executor: 'ramping-vus',
      stages: stages,
    },
    'recreation-resource-search-location': {
      executor: 'ramping-vus',
      stages: stages,
    },
    sitemap: {
      executor: 'ramping-vus',
      stages: stages,
    },
  },
  thresholds: {
    http_req_duration: ['p(99)<1500'], // 99% of requests must complete below 1.5s
  },
  // Keep a conservative global cap so local runs do not overload immediately.
  rps: 450,
};

const RESOURCE_IDS = parseCsv(__ENV.RESOURCE_IDS, [
  'REC204117',
  'REC1222',
  'REC160773',
]);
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

const testGetRoute = (route) => {
  const url = __ENV.SERVER_HOST + route;
  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
  };
  const res = http.get(url, params);
  checkStatus(res, route, 200);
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
