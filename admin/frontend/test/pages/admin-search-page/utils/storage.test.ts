import { beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_SEARCH_STORAGE_KEYS } from '@/pages/search/constants';
import {
  readAdminSearchLastSearch,
  writeAdminSearchLastSearch,
} from '@/pages/search/utils/storage';

describe('last admin search storage', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('returns an empty search when nothing is saved', () => {
    expect(readAdminSearchLastSearch()).toEqual({});
  });

  it('round-trips the saved search', () => {
    writeAdminSearchLastSearch({ district: 'DCK', sort: 'district_desc' });

    expect(readAdminSearchLastSearch()).toEqual({
      district: 'DCK',
      sort: 'district_desc',
    });
  });

  it('drops invalid saved values and survives corrupt JSON', () => {
    sessionStorage.setItem(
      ADMIN_SEARCH_STORAGE_KEYS.lastSearch,
      JSON.stringify({ page_size: 7, q: 'tamihi' }),
    );
    expect(readAdminSearchLastSearch()).toEqual({ q: 'tamihi' });

    sessionStorage.setItem(ADMIN_SEARCH_STORAGE_KEYS.lastSearch, '{oops');
    expect(readAdminSearchLastSearch()).toEqual({});
  });
});
