import { useRef } from 'react';
import { useBlocker } from '@tanstack/react-router';
import { DeleteConfirmationModal } from '@/components/delete-confirmation-modal/DeleteConfirmationModal';

/**
 * Warns before leaving the page while `isDirty` is true. In app navigation
 * gets a confirm modal, refresh/close gets the browser's native prompt.
 */
export function useUnsavedChangesGuard(isDirty: boolean) {
  const bypassRef = useRef(false);

  const { status, proceed, reset } = useBlocker({
    shouldBlockFn: () => {
      if (bypassRef.current) {
        bypassRef.current = false;
        return false;
      }
      return isDirty;
    },
    enableBeforeUnload: isDirty,
    withResolver: true,
  });

  const unsavedChangesModal = (
    <DeleteConfirmationModal
      show={status === 'blocked'}
      title="Leave without saving?"
      description="You have unsaved changes. If you leave now, they will be lost."
      onCancel={() => reset?.()}
      onConfirm={() => proceed?.()}
      cancelText="Stay"
      confirmText="Leave"
      confirmIcon={null}
    />
  );

  return {
    allowNavigation: () => {
      bypassRef.current = true;
    },
    unsavedChangesModal,
  };
}
