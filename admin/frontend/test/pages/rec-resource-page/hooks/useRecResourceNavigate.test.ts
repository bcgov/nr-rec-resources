import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useRecResourceNavigate } from '@/pages/rec-resource-page/hooks/useRecResourceNavigate';

const mockNavigate = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
}));

describe('useRecResourceNavigate', () => {
  it('always replaces the history entry', () => {
    const { result } = renderHook(() => useRecResourceNavigate());

    result.current({
      to: '/rec-resource/$id/notes',
      params: { id: 'REC1' },
    });

    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/rec-resource/$id/notes',
      params: { id: 'REC1' },
      replace: true,
    });
  });
});
