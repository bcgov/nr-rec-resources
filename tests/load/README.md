# k6 Load Testing

This directory contains k6 load tests for both **public** and **admin**
backends.

## Prerequisites

1. Install k6 - <https://k6.io/docs/get-started/installation/>

## Running Tests

### Public Backend Tests

Tests the public-facing API endpoints (search, resource detail, filters).

Covered endpoints include:

- `/v1/recreation-resource/search` (basic, paginated, filtered, multi-filter)
- `/v1/recreation-resource/:id`
- `/v1/recreation-resource/suggestions`
- `/v1/recreation-resource/alphabetical`
- `/v1/recreation-resource/summary`
- `/v1/recreation-resource/geometry`
- `/v1/recreation-resource/:id/site-operator`
- `/sitemap.xml`

```bash
# Local development (default: http://localhost:8000)
cd /Users/ayeshaayesha/nr-rec-resources
make load_test_public

# Custom server
make load_test_public SERVER_HOST=https://dev.example.com

# Save results to CSV
make load_test_public SAVE_RESULTS=true
```

### Admin Backend Tests

Tests admin-specific endpoints including image uploads and search/suggestions.

Covered endpoints include:

- `/api/recreation-resources/search`
- `/api/recreation-resources/suggestions`
- `/api/recreation-resources/next-rec-resource-id`
- `/api/recreation-resources/pending-requests`
- `/api/recreation-resources/:rec_resource_id`
- `/api/recreation-resources/:rec_resource_id/spatial-submissions`
- `/api/v1/recreation-resources/:rec_resource_id/images/*` (presign/finalize)
- `/api/v1/recreation-resources/:rec_resource_id/docs/*` (presign/finalize)

> **Important**: Admin endpoints are normally protected by authentication. For
> load testing, temporarily disable auth guards on your target environment.

```bash
# Local development (default: http://localhost:8001)
cd /Users/ayeshaayesha/nr-rec-resources
make load_test_admin

# Custom server (e.g., dev environment with auth disabled)
make load_test_admin SERVER_HOST=https://admin-dev.example.com

# Save results to CSV
make load_test_admin SAVE_RESULTS=true
```

### Run All Tests

```bash
cd /Users/ayeshaayesha/nr-rec-resources
make load_test_all

# Custom public and admin hosts
make load_test_all SERVER_HOST=https://public-dev.example.com ADMIN_SERVER_HOST=https://admin-dev.example.com
```

### Load Profile

Both test suites use ramping VU (virtual user) stages:

- **Public**: 12 scenarios, each ramps to 50 VUs (global RPS capped at 450)
- **Admin**: 8 scenarios (read endpoints ramp to 40 VUs, upload endpoints ramp
  to 25 VUs)

### Thresholds

- **Public**: 99% of requests must complete under 1.5s
- **Admin**: 99% of requests must complete under 3s (uploads may be slower)

## AWS API Gateway Notes

When testing against AWS-hosted environments you may need to disable rate
limiting on the API Gateway WAF `/infrastructure/api/waf.tf`

## Results

Results are saved to `k6_results/` when `SAVE_RESULTS=true`:

- `public_load_test_results.csv`
- `admin_load_test_results.csv`

## Optional Environment Variables

These can be passed to `make` (for example,
`make load_test_public RESOURCE_IDS=REC1,REC2`):

- **Public**
  - `RESOURCE_IDS`: Comma-separated resource IDs used for `:id` endpoints
  - `GEOMETRY_IDS_SMALL`: Comma-separated resource IDs used for smaller geometry
    payloads
  - `GEOMETRY_IDS_MEDIUM`: Comma-separated resource IDs used for medium geometry
    payloads
  - `SUGGESTION_TERMS`: Comma-separated search terms for suggestions endpoint
  - `ALPHABETICAL_LETTERS`: Comma-separated letter set for alphabetical endpoint
  - `GEO_POINTS`: Comma-separated `lat,lon` pairs used for location search
    (format example: `49.28,-123.12`)
- **Admin**
  - `RESOURCE_IDS`: Comma-separated resource IDs used for resource-specific
    routes
  - `SEARCH_TERMS`: Comma-separated terms for search/suggestions scenarios
