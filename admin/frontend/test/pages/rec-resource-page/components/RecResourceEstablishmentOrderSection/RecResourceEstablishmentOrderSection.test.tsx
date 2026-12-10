import { RecResourceEstablishmentOrderSection } from '@/pages/rec-resource-page/components/RecResourceEstablishmentOrderSection';
import {
  render,
  screen,
  waitFor,
  within,
  fireEvent,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import * as services from '@/services';
import * as fileUtils from '@shared/utils';
import { buildDownloadFileName } from '@shared/utils/downloadFileName';
import * as notificationStore from '@/store/notificationStore';
import { handleApiError } from '@/services/utils/errorHandler';
import { useAuthorizations } from '@/hooks/useAuthorizations';

vi.mock('@/services');
vi.mock('@shared/utils');
vi.mock('@/store/notificationStore');
vi.mock('@/services/utils/errorHandler');
vi.mock('@/hooks/useAuthorizations', () => ({
  useAuthorizations: vi.fn(),
}));
vi.mock('@/pages/rec-resource-page/validation/fileUploadSchema', () => ({
  createFileUploadValidator: vi.fn(() => ({
    safeParse: vi.fn(() => ({ success: true, data: {} })),
  })),
}));

const mockDocumentUploadModal = vi.fn(
  ({
    show,
    file,
    fileName,
    fileNameError,
    onFileNameChange,
    onCancel,
    onConfirm,
    title,
  }: any) =>
    show && file ? (
      <div role="dialog" data-testid="document-upload-modal">
        <div>{title || 'Upload document'}</div>
        <input
          type="text"
          value={fileName}
          onChange={(e) => onFileNameChange?.(e.target.value)}
        />
        {fileNameError && <div>{fileNameError}</div>}
        <button onClick={onCancel}>Cancel</button>
        <button onClick={onConfirm}>Upload</button>
      </div>
    ) : null,
);

// Mock DocumentUploadModal and DeleteFileModal to avoid router/store dependencies
vi.mock('@/components/file/DocumentUploadModal', () => ({
  DocumentUploadModal: (props: any) => mockDocumentUploadModal(props),
}));
vi.mock('@/components/delete-confirmation-modal/DeleteFileModal', () => ({
  DeleteFileModal: ({
    show,
    file,
    onCancel,
    onConfirm,
    title,
    alertText,
    confirmationText,
  }: any) =>
    show && file ? (
      <div role="dialog" data-testid="delete-file-modal">
        <div>{title || 'Delete file'}</div>
        {alertText && <div role="alert">{alertText}</div>}
        <div>
          {confirmationText || 'Are you sure you want to delete this file?'}
        </div>
        <div>{file.name}</div>
        <button onClick={onCancel}>Cancel</button>
        <button onClick={onConfirm}>Delete</button>
      </div>
    ) : null,
}));
const mockDocs = [
  {
    s3_key: 'doc1',
    title: 'Test Document',
    url: 'https://example.com/doc.pdf',
    extension: 'pdf',
    created_at: '2023-01-15T00:00:00Z',
  },
];

const mockRefetch = vi.fn();
const mockUploadMutation = vi.fn();
const mockDeleteMutation = vi.fn();

const setupMocks = (docs = mockDocs, isLoading = false) => {
  vi.mocked(services.useGetEstablishmentOrderDocs).mockReturnValue({
    data: docs,
    isLoading,
    refetch: mockRefetch,
  } as any);

  vi.mocked(services.useUploadEstablishmentOrderDoc).mockReturnValue({
    mutateAsync: mockUploadMutation,
  } as any);

  vi.mocked(services.useDeleteEstablishmentOrderDoc).mockReturnValue({
    mutateAsync: mockDeleteMutation,
  } as any);

  vi.mocked(fileUtils.getFileNameWithoutExtension).mockImplementation((file) =>
    file.name.replace(/\.[^/.]+$/, ''),
  );
  vi.mocked(fileUtils.buildFileNameWithExtension).mockImplementation(
    (name, ext) => `${name}.${ext}`,
  );
  vi.mocked(fileUtils.buildDownloadFileName).mockImplementation(
    buildDownloadFileName,
  );
  vi.mocked(fileUtils.downloadUrlAsFile).mockResolvedValue(undefined);

  vi.mocked(handleApiError).mockResolvedValue({
    statusCode: 500,
    message: 'Error occurred',
    isResponseError: false,
    isAuthError: false,
  });
};

describe('RecResourceEstablishmentOrderSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    vi.mocked(useAuthorizations).mockReturnValue({
      canView: true,
      canEdit: true,
      canDelete: false,
      isSuperAdmin: false,
      canViewSensitiveInfo: false,
      canViewAdjudicationReports: false,
      canViewPartnerSensitiveInfo: false,
      canManagePartners: false,
    });
    setupMocks();
  });

  afterEach(() => {
    // Ensure any hidden file inputs created by upload handler are removed
    document
      .querySelectorAll('input[type="file"]')
      .forEach((el) => el.parentElement?.removeChild(el));
  });

  const generateDocs = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      s3_key: `doc${i + 1}`,
      title: `Document ${i + 1}`,
      url: `https://example.com/doc${i + 1}.pdf`,
      extension: 'pdf',
      created_at: '2023-01-15T00:00:00Z',
    }));

  it('renders with loading state', () => {
    setupMocks([], true);

    render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

    expect(screen.getByText('Establishment orders')).toBeInTheDocument();
  });

  it('renders documents when loaded', () => {
    render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

    expect(screen.getByText('Establishment orders')).toBeInTheDocument();
  });

  it('handles download action successfully', async () => {
    const user = userEvent.setup();

    render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

    const downloadButton = screen.getByRole('button', { name: /download/i });
    await user.click(downloadButton);

    expect(fileUtils.buildFileNameWithExtension).toHaveBeenCalledWith(
      'Test Document',
      'pdf',
    );
    expect(notificationStore.addSuccessNotification).toHaveBeenCalledWith(
      'Downloading "Test Document.pdf"...',
    );
    expect(fileUtils.downloadUrlAsFile).toHaveBeenCalledWith(
      'https://example.com/doc.pdf',
      'docs.sitesandtrailsbc.123.establishment-order.test-document.pdf',
    );
  });

  it('handles download failure with error notification', async () => {
    const user = userEvent.setup();
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    vi.mocked(fileUtils.downloadUrlAsFile).mockRejectedValue(
      new Error('Download failed'),
    );

    render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

    const downloadButton = screen.getByRole('button', { name: /download/i });
    await user.click(downloadButton);

    await waitFor(() => {
      expect(notificationStore.addErrorNotification).toHaveBeenCalledWith(
        'Failed to download "Test Document.pdf". Please try again.',
      );
    });

    consoleErrorSpy.mockRestore();
  });

  it('handles view action by opening document in new window', async () => {
    const user = userEvent.setup();
    const mockOpen = vi.fn();
    window.open = mockOpen;

    render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

    const viewButton = screen.getByRole('button', { name: /view/i });
    await user.click(viewButton);

    expect(mockOpen).toHaveBeenCalledWith(
      'https://example.com/doc.pdf',
      '_blank',
    );
  });

  describe('upload functionality', () => {
    it('renders upload button', () => {
      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      expect(screen.getByText('Upload')).toBeInTheDocument();
    });

    it('creates file input element for uploads', async () => {
      const user = userEvent.setup();

      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      const uploadButton = screen.getByText('Upload');
      await user.click(uploadButton);

      const fileInput = document.querySelector('input[type="file"]');
      expect(fileInput).toBeInTheDocument();
      expect(fileInput).toHaveAttribute('accept', 'application/pdf');
    });

    it('shows description with maximum documents info', () => {
      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);
      expect(screen.getByText(/Maximum 30 documents\./i)).toBeInTheDocument();
    });

    it('disables upload and shows warning when max uploads reached', async () => {
      const user = userEvent.setup();

      setupMocks(generateDocs(30), false);
      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      const uploadTile = screen.getByTestId('upload-tile');
      expect(uploadTile).toHaveClass('disabled');
      expect(screen.getByText('Upload')).toBeInTheDocument();

      expect(
        screen.getByText(
          /Upload limit reached\. Maximum 30 documents allowed\./i,
        ),
      ).toBeInTheDocument();

      await user.click(uploadTile);
      expect(
        document.querySelector('input[type="file"]'),
      ).not.toBeInTheDocument();
    });

    it('does not show warning and allows upload when below max', async () => {
      const user = userEvent.setup();

      setupMocks(generateDocs(2), false);
      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      expect(
        screen.queryByText(
          /Upload limit reached\. Maximum 30 documents allowed\./i,
        ),
      ).not.toBeInTheDocument();

      const uploadTile = screen.getByTestId('upload-tile');
      await user.click(uploadTile);
      const fileInput = document.querySelector('input[type="file"]');
      expect(fileInput).toBeInTheDocument();
      expect(fileInput).toHaveAttribute('accept', 'application/pdf');
    });

    it('opens upload modal when a PDF is dropped on the upload tile', async () => {
      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      const uploadTile = screen.getByTestId('upload-tile');
      const droppedFile = new File(['pdf-content'], 'drop-test.pdf', {
        type: 'application/pdf',
      });

      fireEvent.dragEnter(uploadTile, {
        dataTransfer: { files: [droppedFile], types: ['Files'] },
      });
      fireEvent.drop(uploadTile, {
        dataTransfer: { files: [droppedFile], types: ['Files'] },
      });

      await waitFor(() => {
        expect(screen.getByTestId('document-upload-modal')).toBeInTheDocument();
      });
      expect(
        screen.getByText('Upload establishment order'),
      ).toBeInTheDocument();
    });

    it('allows uploads for archived resources when user is super admin', async () => {
      const user = userEvent.setup();
      vi.mocked(useAuthorizations).mockReturnValue({
        canView: true,
        canEdit: true,
        isSuperAdmin: true,
      } as any);

      render(
        <RecResourceEstablishmentOrderSection recResourceId="123" isArchived />,
      );

      const uploadTile = screen.getByTestId('upload-tile');
      expect(uploadTile).not.toHaveClass('disabled');

      await user.click(uploadTile);
      const fileInput = document.querySelector('input[type="file"]');
      expect(fileInput).toBeInTheDocument();
    });
  });

  describe('delete functionality', () => {
    it('opens delete modal when clicking delete button', async () => {
      const user = userEvent.setup();

      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      const deleteButton = screen.getAllByRole('button', {
        name: /delete/i,
      })[0];
      await user.click(deleteButton);

      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(modal).toBeInTheDocument();
        expect(
          within(modal).getByText(
            /Are you sure you want to delete this establishment order\?/i,
          ),
        ).toBeInTheDocument();
      });
    });

    it('displays custom delete modal title', async () => {
      const user = userEvent.setup();

      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      const deleteButton = screen.getAllByRole('button', {
        name: /delete/i,
      })[0];
      await user.click(deleteButton);

      await waitFor(() => {
        const modal = screen.getByRole('dialog');
        expect(
          within(modal).getByText(/Delete establishment order/i),
        ).toBeInTheDocument();
      });
    });

    it('displays custom establishment order delete alert text', async () => {
      const user = userEvent.setup();

      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      const deleteButton = screen.getAllByRole('button', {
        name: /delete/i,
      })[0];
      await user.click(deleteButton);

      await waitFor(() => {
        expect(
          screen.getByText(
            /Deleting this establishment order document is permanent and cannot be undone\./i,
          ),
        ).toBeInTheDocument();
      });
    });

    it('deletes file successfully', async () => {
      const user = userEvent.setup();

      mockDeleteMutation.mockResolvedValueOnce({ success: true });

      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      const deleteButton = screen.getAllByRole('button', {
        name: /delete/i,
      })[0];
      await user.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      const modal = screen.getByRole('dialog');
      const confirmButton = within(modal).getByRole('button', {
        name: /delete/i,
      });
      await user.click(confirmButton);

      await waitFor(() => {
        expect(mockDeleteMutation).toHaveBeenCalledWith({
          recResourceId: '123',
          s3Key: 'doc1',
        });
        expect(notificationStore.addSuccessNotification).toHaveBeenCalledWith(
          'Establishment order "Test Document" deleted successfully.',
        );
        expect(mockRefetch).toHaveBeenCalled();
      });
    });

    it('handles delete error', async () => {
      const user = userEvent.setup();

      mockDeleteMutation.mockRejectedValueOnce(new Error('Delete failed'));

      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      const deleteButton = screen.getAllByRole('button', {
        name: /delete/i,
      })[0];
      await user.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      const modal = screen.getByRole('dialog');
      const confirmButton = within(modal).getByRole('button', {
        name: /delete/i,
      });
      await user.click(confirmButton);

      await waitFor(() => {
        expect(notificationStore.addErrorNotification).toHaveBeenCalledWith(
          '500 - Failed to delete establishment order "Test Document": Error occurred. Please try again.',
        );
      });
    });

    it('cancels delete when clicking cancel', async () => {
      const user = userEvent.setup();

      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      const deleteButton = screen.getAllByRole('button', {
        name: /delete/i,
      })[0];
      await user.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      const modal = screen.getByRole('dialog');
      const cancelButton = within(modal).getByRole('button', {
        name: /cancel/i,
      });
      await user.click(cancelButton);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      expect(mockDeleteMutation).not.toHaveBeenCalled();
    });
  });

  describe('DocumentUploadModal and DeleteFileModal integration', () => {
    it('uses DocumentUploadModal with custom establishment order title', async () => {
      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);
      expect(
        screen.queryByText('Upload establishment order'),
      ).not.toBeInTheDocument();
    });

    it('disables the default upload alert for establishment order uploads', () => {
      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);

      expect(mockDocumentUploadModal).toHaveBeenCalled();
      const lastProps = mockDocumentUploadModal.mock.lastCall?.[0];
      expect(lastProps?.showAlert).toBe(false);
    });

    it('uses DeleteFileModal with custom establishment order props', async () => {
      render(<RecResourceEstablishmentOrderSection recResourceId="123" />);
      expect(
        screen.queryByText('Delete establishment order'),
      ).not.toBeInTheDocument();
    });
  });
});
