import exec from 'k6/execution';
import http from 'k6/http';
import checkStatus from '../utils/checkStatus.js'; // eslint-disable-line

const parseCsv = (value, fallback) =>
  value
    ? value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    : fallback;

// Comment out auth guards before running:
//  - resource-images.controller.ts
//  - resource-docs.controller.ts
//  - recreation-resource.controller.ts
//  - user-context.service.ts - returns 'LOAD_TEST_USER' when no auth token

const API_BASE = `${__ENV.SERVER_HOST}/api`;
const API_V1_BASE = `${__ENV.SERVER_HOST}/api/v1`;
const HEADERS = { headers: { 'Content-Type': 'application/json' } };
const RESOURCE_IDS = parseCsv(__ENV.RESOURCE_IDS, [
  'REC204117',
  'REC1222',
  'REC160773',
  'REC203239',
  'REC6866',
]);
const SEARCH_TERMS = parseCsv(__ENV.SEARCH_TERMS, [
  'tofino',
  'campbell',
  'lake',
  'trail',
  'park',
  'river',
]);
const DOC_NAMES = [
  'site-map.pdf',
  'trail-guide.pdf',
  'campground-rules.pdf',
  'access-directions.pdf',
];

const uploadStages = [
  { duration: '1m', target: 10 },
  { duration: '3m', target: 20 },
  { duration: '5m', target: 25 },
  { duration: '3m', target: 20 },
  { duration: '2m', target: 15 },
  { duration: '1m', target: 0 },
];

const apiStages = [
  { duration: '2m', target: 10 },
  { duration: '5m', target: 20 },
  { duration: '5m', target: 30 },
  { duration: '2m', target: 40 },
  { duration: '3m', target: 20 },
  { duration: '1m', target: 0 },
];

export const options = {
  scenarios: {
    'admin-image-upload': { executor: 'ramping-vus', stages: uploadStages },
    'admin-document-upload': { executor: 'ramping-vus', stages: uploadStages },
    'admin-suggestions-search': { executor: 'ramping-vus', stages: apiStages },
    'admin-resource-search': { executor: 'ramping-vus', stages: apiStages },
    'admin-next-rec-resource-id': {
      executor: 'ramping-vus',
      stages: apiStages,
    },
    'admin-pending-requests': { executor: 'ramping-vus', stages: apiStages },
    'admin-resource-get': { executor: 'ramping-vus', stages: apiStages },
    'admin-resource-spatial-submissions': {
      executor: 'ramping-vus',
      stages: apiStages,
    },
  },
  thresholds: {
    'http_req_duration{scenario:admin-image-upload}': ['p(95)<5000'],
    'http_req_duration{scenario:admin-document-upload}': ['p(95)<5000'],
    'http_req_duration{scenario:admin-suggestions-search}': ['p(99)<2000'],
    'http_req_duration{scenario:admin-resource-search}': ['p(99)<2500'],
    'http_req_duration{scenario:admin-next-rec-resource-id}': ['p(99)<1500'],
    'http_req_duration{scenario:admin-pending-requests}': ['p(99)<2500'],
    'http_req_duration{scenario:admin-resource-get}': ['p(99)<2000'],
    'http_req_duration{scenario:admin-resource-spatial-submissions}': [
      'p(99)<2500',
    ],
  },
  rps: 100,
};

const randomFrom = (arr) => arr[Math.floor(Math.random() * arr.length)];

function testSuggestionsSearch() {
  const term = randomFrom(SEARCH_TERMS);
  const res = http.get(
    `${API_BASE}/recreation-resources/suggestions?search_term=${term}`,
    HEADERS,
  );
  checkStatus(res, `suggestions-search-${term}`, 200);
}

function testResourceSearch() {
  const term = randomFrom(SEARCH_TERMS);
  const res = http.get(
    `${API_BASE}/recreation-resources/search?q=${term}&page=1`,
    HEADERS,
  );
  checkStatus(res, `resource-search-${term}`, 200);
}

function testNextRecResourceId() {
  const res = http.get(
    `${API_BASE}/recreation-resources/next-rec-resource-id`,
    HEADERS,
  );
  checkStatus(res, 'next-rec-resource-id', 200);
}

function testPendingRequests() {
  const res = http.get(
    `${API_BASE}/recreation-resources/pending-requests`,
    HEADERS,
  );
  checkStatus(res, 'pending-requests', 200);
}

function testResourceGet(resourceId) {
  const res = http.get(
    `${API_BASE}/recreation-resources/${resourceId}`,
    HEADERS,
  );
  checkStatus(res, `resource-get-${resourceId}`, 200);
}

function testResourceSpatialSubmissions(resourceId) {
  const res = http.get(
    `${API_BASE}/recreation-resources/${resourceId}/spatial-submissions`,
    HEADERS,
  );
  checkStatus(res, `resource-spatial-submissions-${resourceId}`, 200);
}

// Image upload: presign → finalize (S3 upload skipped)
function testImageUpload(resourceId) {
  const fileName = `load-test-${Date.now()}`;

  // Presign
  const presignRes = http.post(
    `${API_V1_BASE}/recreation-resources/${resourceId}/images/presign?fileName=${fileName}`,
    null,
    HEADERS,
  );
  if (!checkStatus(presignRes, 'image-presign', 201)) return;

  let imageId;
  try {
    imageId = JSON.parse(presignRes.body).image_id;
  } catch {
    console.error('Failed to parse presign response');
    return;
  }
  if (!imageId) {
    console.error('No image_id in presign response');
    return;
  }

  // Finalize (S3 upload skipped)
  const finalizeRes = http.post(
    `${API_V1_BASE}/recreation-resources/${resourceId}/images/finalize`,
    JSON.stringify({
      image_id: imageId,
      file_name: `${fileName}.webp`,
      file_size_original: 800 * 1024,
      file_size_scr: 250 * 1024,
      file_size_pre: 100 * 1024,
      file_size_thm: 30 * 1024,
    }),
    HEADERS,
  );
  checkStatus(finalizeRes, 'image-finalize', 201);
}

// Document upload: presign → finalize (S3 upload skipped)
function testDocumentUpload(resourceId) {
  const fileName = randomFrom(DOC_NAMES);

  // Presign
  const presignRes = http.post(
    `${API_V1_BASE}/recreation-resources/${resourceId}/docs/presign?fileName=${fileName}`,
    null,
    HEADERS,
  );
  if (!checkStatus(presignRes, 'doc-presign', 201)) return;

  let documentId;
  try {
    documentId = JSON.parse(presignRes.body).document_id;
  } catch {
    console.error('Failed to parse doc presign response');
    return;
  }
  if (!documentId) {
    console.error('No document_id in presign response');
    return;
  }

  // Finalize (S3 upload skipped)
  const finalizeRes = http.post(
    `${API_V1_BASE}/recreation-resources/${resourceId}/docs/finalize`,
    JSON.stringify({
      document_id: documentId,
      file_name: fileName,
      extension: 'pdf',
      file_size: 500 * 1024,
    }),
    HEADERS,
  );
  checkStatus(finalizeRes, 'doc-finalize', 201);
}

export default function () {
  const resourceId = randomFrom(RESOURCE_IDS);
  const scenario = exec.scenario.name;

  if (scenario === 'admin-image-upload') {
    testImageUpload(resourceId);
  }
  if (scenario === 'admin-document-upload') {
    testDocumentUpload(resourceId);
  }
  if (scenario === 'admin-suggestions-search') {
    testSuggestionsSearch();
  }
  if (scenario === 'admin-resource-search') {
    testResourceSearch();
  }
  if (scenario === 'admin-next-rec-resource-id') {
    testNextRecResourceId();
  }
  if (scenario === 'admin-pending-requests') {
    testPendingRequests();
  }
  if (scenario === 'admin-resource-get') {
    testResourceGet(resourceId);
  }
  if (scenario === 'admin-resource-spatial-submissions') {
    testResourceSpatialSubmissions(resourceId);
  }
}
