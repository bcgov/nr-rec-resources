import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useBlocker } from '@tanstack/react-router';
import { render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-router', () => ({
  useBlocker: vi.fn(),
}));

const proceed = vi.fn();
const reset = vi.fn();

function mockBlocker(status: 'idle' | 'blocked') {
  vi.mocked(useBlocker).mockReturnValue({
    status,
    proceed,
    reset,
  } as any);
}

function getShouldBlockFn() {
  const opts = vi.mocked(useBlocker).mock.lastCall![0] as any;
  return opts.shouldBlockFn as () => boolean;
}

describe('useUnsavedChangesGuard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBlocker('idle');
  });

  it('blocks only when dirty', () => {
    const { rerender } = renderHook(
      ({ dirty }) => useUnsavedChangesGuard(dirty),
      { initialProps: { dirty: false } },
    );
    expect(getShouldBlockFn()()).toBe(false);

    rerender({ dirty: true });
    expect(getShouldBlockFn()()).toBe(true);
    expect(vi.mocked(useBlocker).mock.lastCall![0]).toMatchObject({
      enableBeforeUnload: true,
      withResolver: true,
    });
  });

  it('lets exactly one navigation through after allowNavigation', () => {
    const { result } = renderHook(() => useUnsavedChangesGuard(true));

    result.current.allowNavigation();
    expect(getShouldBlockFn()()).toBe(false);
    expect(getShouldBlockFn()()).toBe(true);
  });

  it('shows the modal when blocked and wires Stay/Leave', async () => {
    mockBlocker('blocked');
    const { result } = renderHook(() => useUnsavedChangesGuard(true));
    render(result.current.unsavedChangesModal);

    expect(screen.getByText('Leave without saving?')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Stay' }));
    expect(reset).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(proceed).toHaveBeenCalled();
  });
});
