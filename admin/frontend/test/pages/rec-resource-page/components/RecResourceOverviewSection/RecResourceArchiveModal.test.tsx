import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RecResourceArchiveModal } from '@/pages/rec-resource-page/components/RecResourceOverviewSection/RecResourceArchiveModal';
import { ResponseError } from '@/services/recreation-resource-admin';

// Mock dependencies
const mockMutateAsync = vi.fn();
vi.mock(
  '@/services/hooks/recreation-resource-admin/useArchiveRecResource',
  () => ({
    useArchiveRecResource: () => ({
      mutateAsync: mockMutateAsync,
    }),
  }),
);

vi.mock('@shared/utils/capitalizeWords', () => ({
  capitalizeWords: (str: string) => `Capitalized(${str})`,
}));

describe('RecResourceArchiveModal', () => {
  const defaultProps = {
    show: true,
    recResourceId: 'res-123',
    resourceName: 'tennis court',
    onCancel: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('renders correctly when show is true', () => {
    render(<RecResourceArchiveModal {...defaultProps} />);

    // Check modal title via its class or container text
    const titleElement = document.querySelector(
      '.archive-resource-modal__title',
    );
    expect(titleElement).toHaveTextContent('Archive Resource');

    expect(
      screen.getByText('Capitalized(tennis court) (res-123) will be archived.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Once archived, the resource will:'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();

    // Check submit button specifically
    expect(
      screen.getByRole('button', { name: /^Archive resource$/i }),
    ).toBeInTheDocument();
  });

  it('does not render modal content when show is false', () => {
    render(<RecResourceArchiveModal {...defaultProps} show={false} />);
    expect(
      screen.queryByRole('heading', { name: 'Archive Resource' }),
    ).not.toBeInTheDocument();
  });

  it('handles successful archive flow', async () => {
    const user = userEvent.setup();
    mockMutateAsync.mockResolvedValueOnce(undefined);

    render(<RecResourceArchiveModal {...defaultProps} />);

    const archiveButton = screen.getByRole('button', {
      name: /^Archive Resource$/i,
    });
    await user.click(archiveButton);

    expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    expect(mockMutateAsync).toHaveBeenCalledWith({ recResourceId: 'res-123' });

    await waitFor(() => {
      expect(defaultProps.onCancel).toHaveBeenCalledTimes(1);
    });
  });

  it('handles archive failure and error state flow', async () => {
    const user = userEvent.setup();
    mockMutateAsync.mockRejectedValueOnce(new Error('Network error'));

    render(<RecResourceArchiveModal {...defaultProps} />);

    // Click archive and trigger error state
    const archiveButton = screen.getByRole('button', {
      name: /^Archive Resource$/i,
    });
    await user.click(archiveButton);

    expect(mockMutateAsync).toHaveBeenCalledTimes(1);

    // Verify error UI state
    await waitFor(() => {
      expect(screen.getByText('Network error')).toBeInTheDocument();
      expect(screen.getByText('No changes were made.')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();

    // Test clicking Dismiss calls onCancel and resets error state
    const dismissButton = screen.getByRole('button', { name: 'Dismiss' });
    await user.click(dismissButton);

    expect(defaultProps.onCancel).toHaveBeenCalledTimes(1);
  });

  it('resets error state when handleCancel is called via Cancel button', async () => {
    const user = userEvent.setup();
    mockMutateAsync.mockRejectedValueOnce(new Error('Failed'));

    const { rerender } = render(<RecResourceArchiveModal {...defaultProps} />);

    // Trigger error state
    await user.click(
      screen.getByRole('button', { name: /^Archive Resource$/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('Failed')).toBeInTheDocument();
    });

    // Click Dismiss (which maps to handleCancel)
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(defaultProps.onCancel).toHaveBeenCalled();

    // Re-render / simulate closing and reopening or resetting
    rerender(<RecResourceArchiveModal {...defaultProps} show={false} />);
    rerender(<RecResourceArchiveModal {...defaultProps} show={true} />);

    // Should be back to normal state
    expect(
      screen.queryByText("Resource couldn't be archived"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('Once archived, the resource will:'),
    ).toBeInTheDocument();
  });

  it.each([
    {
      body: { message: 'Active SNCSC request' },
      expected: 'Active SNCSC request',
    },
    {
      body: { message: ['First error', 'Second error'] },
      expected: 'First error',
    },
    { body: { message: [] }, expected: "Resource couldn't be archived" },
    { body: { message: [''] }, expected: "Resource couldn't be archived" },
    { body: {}, expected: "Resource couldn't be archived" },
  ])('displays the API error for $body', async ({ body, expected }) => {
    const response = new Response(JSON.stringify(body), { status: 400 });
    mockMutateAsync.mockRejectedValueOnce(new ResponseError(response));
    const user = userEvent.setup();
    render(<RecResourceArchiveModal {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: 'Archive resource' }));

    expect(await screen.findByText(expected)).toBeInTheDocument();
    expect(screen.getByText('No changes were made.')).toBeInTheDocument();
    expect(defaultProps.onCancel).not.toHaveBeenCalled();
    expect(response.bodyUsed).toBe(false);
    expect(screen.queryByText('Second error')).not.toBeInTheDocument();
  });

  it.each([
    new ResponseError(new Response('invalid JSON', { status: 500 })),
    new Error('   '),
    'Unknown failure',
    null,
  ])(
    'displays the default message for an unusable error: %s',
    async (error) => {
      mockMutateAsync.mockRejectedValueOnce(error);
      const user = userEvent.setup();
      render(<RecResourceArchiveModal {...defaultProps} />);

      await user.click(
        screen.getByRole('button', { name: 'Archive resource' }),
      );

      expect(
        await screen.findByText("Resource couldn't be archived"),
      ).toBeInTheDocument();
      expect(defaultProps.onCancel).not.toHaveBeenCalled();
    },
  );

  it('falls back to the ResponseError message when the API has no message', async () => {
    mockMutateAsync.mockRejectedValueOnce(
      new ResponseError(
        new Response('{}', { status: 500 }),
        'Service unavailable',
      ),
    );
    const user = userEvent.setup();
    render(<RecResourceArchiveModal {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: 'Archive resource' }));

    expect(await screen.findByText('Service unavailable')).toBeInTheDocument();
  });

  it('successfully retries an archive after a failure', async () => {
    mockMutateAsync
      .mockRejectedValueOnce(new Error('Temporary failure'))
      .mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    render(<RecResourceArchiveModal {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: 'Archive resource' }));
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(defaultProps.onCancel).toHaveBeenCalledTimes(1));
    expect(mockMutateAsync).toHaveBeenCalledTimes(2);
    expect(mockMutateAsync).toHaveBeenLastCalledWith({
      recResourceId: 'res-123',
    });
  });

  it('resets the error state when closed with the header button', async () => {
    mockMutateAsync.mockRejectedValueOnce(new Error('Temporary failure'));
    const user = userEvent.setup();
    render(<RecResourceArchiveModal {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: 'Archive resource' }));
    await screen.findByText('Temporary failure');
    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(defaultProps.onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Temporary failure')).not.toBeInTheDocument();
    expect(
      screen.getByText('Capitalized(tennis court) (res-123) will be archived.'),
    ).toBeInTheDocument();
  });

  it('allows archiving when the restriction is only whitespace', async () => {
    mockMutateAsync.mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    render(
      <RecResourceArchiveModal {...defaultProps} archiveBlockedReason="   " />,
    );

    await user.click(screen.getByRole('button', { name: 'Archive resource' }));

    expect(mockMutateAsync).toHaveBeenCalledWith({ recResourceId: 'res-123' });
    await waitFor(() => expect(defaultProps.onCancel).toHaveBeenCalledTimes(1));
  });

  it('shows blocked archive message and hides archive action when archive is restricted', () => {
    render(
      <RecResourceArchiveModal
        {...defaultProps}
        archiveBlockedReason="Resource cannot be archived while there is an active SNCSC request."
      />,
    );

    expect(
      screen.getByText(
        'Resource cannot be archived while there is an active SNCSC request.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Archive resource/i }),
    ).not.toBeInTheDocument();
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });
});
