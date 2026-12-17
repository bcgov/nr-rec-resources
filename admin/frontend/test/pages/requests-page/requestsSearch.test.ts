import { describe, expect, it } from 'vitest';
import { validateRequestsSearch } from '@/pages/requests-page/requestsSearch';

describe('validateRequestsSearch', () => {
  it('keeps valid sort, direction, page and page size', () => {
    expect(
      validateRequestsSearch({
        sort: 'requested_at',
        dir: 'desc',
        page: '3',
        page_size: '50',
      }),
    ).toEqual({ sort: 'requested_at', dir: 'desc', page: 3, page_size: 50 });
  });

  it('drops defaults and invalid values', () => {
    expect(
      validateRequestsSearch({
        sort: 'nope',
        dir: 'sideways',
        page: '1',
        page_size: '25',
      }),
    ).toEqual({});
    expect(validateRequestsSearch({ page: '-2', page_size: '999' })).toEqual(
      {},
    );
  });

  it('defaults direction to asc when only sort is given', () => {
    expect(validateRequestsSearch({ sort: 'name' })).toEqual({
      sort: 'name',
      dir: 'asc',
    });
  });
});
