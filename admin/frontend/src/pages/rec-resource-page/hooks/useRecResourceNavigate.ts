import { useCallback } from 'react';
import { useNavigate } from '@tanstack/react-router';

/**
 * useNavigate for moving around inside a single resource (tabs, edit, cancel, save).
 * Always replaces the history entry so browser back leaves the resource in one step,
 * back to wherever staff came from (search, requests). Entering a resource should
 * still use a normal push.
 */
export function useRecResourceNavigate() {
  const navigate = useNavigate();

  const replaceNavigate = useCallback(
    (options: Parameters<typeof navigate>[0]) =>
      navigate({ ...options, replace: true }),
    [navigate],
  );

  // cast keeps the typed route/params inference callers get from useNavigate
  return replaceNavigate as typeof navigate;
}
