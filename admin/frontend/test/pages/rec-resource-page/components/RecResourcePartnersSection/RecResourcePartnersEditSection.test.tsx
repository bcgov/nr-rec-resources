import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RecResourcePartnersEditSection } from '@/pages/rec-resource-page/components/RecResourcePartnersSection/RecResourcePartnersEditSection';
import { AgreementHolderClientPublicViewDto } from '@/services/recreation-resource-admin';

const { mockUpdate, mockDelete, mockNavigate, mockAddErrorNotification } =
  vi.hoisted(() => ({
    mockUpdate: vi.fn(),
    mockDelete: vi.fn(),
    mockNavigate: vi.fn(),
    mockAddErrorNotification: vi.fn(),
  }));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('@/services/hooks/recreation-resource-admin', () => ({
  useUpdateAgreementHolder: () => ({ mutateAsync: mockUpdate }),
  useDeleteAgreementHolder: () => ({
    mutateAsync: mockDelete,
    isPending: false,
  }),
}));

vi.mock('@/hooks/useAuthorizations', () => ({
  ROLES: { SUPER_ADMIN: 'rst-super-admin', ADMIN: 'rst-admin' },
  useAuthorizations: () => ({ isSuperAdmin: true }),
}));

vi.mock('@/store/notificationStore', () => ({
  addErrorNotification: mockAddErrorNotification,
}));

const partner = (
  id: number,
  overrides: Partial<AgreementHolderClientPublicViewDto> = {},
): AgreementHolderClientPublicViewDto => ({
  agreement_holder_id: id,
  cancelled: false,
  clientNumber: `0000000${id}`,
  clientName: `Partner ${id}`,
  visible_on_public_website: false,
  ...overrides,
});

function renderSection(partners: AgreementHolderClientPublicViewDto[]) {
  return render(
    <RecResourcePartnersEditSection
      partners={partners}
      recResourceId="REC0002"
    />,
  );
}

/**
 * The Yes radio for a card's visibility toggle. Addressed by id because every
 * card renders an identically-labelled Yes/No pair.
 */
const yesRadio = (id: number) =>
  document.querySelector(
    `#partner-visibility-${id}-yes`,
  ) as HTMLInputElement | null;

const toggleYes = (id: number) => yesRadio(id)!;
const isOn = (id: number) => yesRadio(id)?.checked ?? false;

describe('RecResourcePartnersEditSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdate.mockResolvedValue({
      visible_on_public_website: false,
      agreementEndDate: '2026-09-16',
    });
  });

  describe('public-website visibility is exclusive', () => {
    it('turns the flag off on every other card when one is turned on', () => {
      renderSection([
        partner(1, { visible_on_public_website: true }),
        partner(2),
        partner(3),
      ]);

      expect(isOn(1)).toBe(true);

      fireEvent.click(toggleYes(2));

      expect(isOn(2)).toBe(true);
      expect(isOn(1)).toBe(false);
      expect(isOn(3)).toBe(false);
    });

    it('leaves a cancelled partner untouched', () => {
      renderSection([
        partner(1, { visible_on_public_website: true, cancelled: true }),
        partner(2),
      ]);

      fireEvent.click(toggleYes(2));

      // the cancelled card is frozen and never shown publicly anyway
      expect(isOn(1)).toBe(true);
      expect(isOn(2)).toBe(true);
    });
  });

  describe('cancelling an agreement', () => {
    it('clears the visibility toggle on the cancelled card', async () => {
      renderSection([
        partner(1, { visible_on_public_website: true }),
        partner(2),
      ]);

      expect(isOn(1)).toBe(true);

      // the card's action, then the modal's confirm — both are labelled
      // "Cancel agreement", so the confirm is scoped to the dialog
      fireEvent.click(
        screen.getAllByRole('button', { name: 'Cancel agreement' })[0],
      );
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Cancel agreement' }),
      );

      await waitFor(() =>
        expect(mockUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            agreementHolderId: 1,
            dto: { cancelled: true, agreementEndDate: expect.any(String) },
          }),
        ),
      );
      // the API clears visibility when cancelling; the card mirrors it
      await waitFor(() => expect(isOn(1)).toBe(false));
    });

    it('stamps the end date input with the date the API returned', async () => {
      renderSection([partner(1, { agreementEndDate: '2030-12-31' })]);

      expect(
        (document.querySelector('#agreement-end-1') as HTMLInputElement).value,
      ).toBe('2030-12-31');

      fireEvent.click(
        screen.getAllByRole('button', { name: 'Cancel agreement' })[0],
      );
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Cancel agreement' }),
      );

      await waitFor(() =>
        expect(
          (document.querySelector('#agreement-end-1') as HTMLInputElement)
            .value,
        ).toBe('2026-09-16'),
      );
    });

    it('defaults the cancellation date to today', async () => {
      renderSection([partner(1)]);

      fireEvent.click(
        screen.getAllByRole('button', { name: 'Cancel agreement' })[0],
      );
      await screen.findByRole('dialog');

      const today = new Date();
      today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
      expect(
        (document.querySelector('#cancel-agreement-date') as HTMLInputElement)
          .value,
      ).toBe(today.toISOString().slice(0, 10));
    });

    it('sends the cancellation date the user picked', async () => {
      renderSection([partner(1)]);

      fireEvent.click(
        screen.getAllByRole('button', { name: 'Cancel agreement' })[0],
      );
      const dialog = await screen.findByRole('dialog');

      fireEvent.change(
        document.querySelector('#cancel-agreement-date') as HTMLInputElement,
        { target: { value: '2026-03-04' } },
      );
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Cancel agreement' }),
      );

      await waitFor(() =>
        expect(mockUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            dto: { cancelled: true, agreementEndDate: '2026-03-04' },
          }),
        ),
      );
    });

    it('resets the cancellation date to today on each open', async () => {
      renderSection([partner(1), partner(2)]);

      const dateInput = () =>
        document.querySelector('#cancel-agreement-date') as HTMLInputElement;

      fireEvent.click(
        screen.getAllByRole('button', { name: 'Cancel agreement' })[0],
      );
      const dialog = await screen.findByRole('dialog');
      fireEvent.change(dateInput(), { target: { value: '2026-03-04' } });
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Keep agreement' }),
      );

      fireEvent.click(
        screen.getAllByRole('button', { name: 'Cancel agreement' })[1],
      );
      await screen.findByRole('dialog');

      const today = new Date();
      today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
      expect(dateInput().value).toBe(today.toISOString().slice(0, 10));
    });

    it('warns that the website loses its contact when the shown partner is cancelled', async () => {
      renderSection([partner(1, { visible_on_public_website: true })]);

      fireEvent.click(
        screen.getAllByRole('button', { name: 'Cancel agreement' })[0],
      );
      const dialog = await screen.findByRole('dialog');

      expect(
        within(dialog).getByText(/no partner will be displayed until you/i),
      ).toBeInTheDocument();
    });

    it('says nothing about the website when cancelling a partner that is not shown', async () => {
      renderSection([partner(1)]);

      fireEvent.click(
        screen.getAllByRole('button', { name: 'Cancel agreement' })[0],
      );
      const dialog = await screen.findByRole('dialog');

      expect(
        within(dialog).queryByText(/public website/i),
      ).not.toBeInTheDocument();
    });
  });

  describe('warning before the main contact moves', () => {
    it('warns instead of saving immediately, then saves on confirm', async () => {
      renderSection([
        partner(1, { visible_on_public_website: true }),
        partner(2),
      ]);

      fireEvent.click(toggleYes(2));
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      expect(
        screen.getByText('Partner 2 will be displayed on the public website.'),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          'Only one partner can be displayed at a time, so Partner 1 will no longer be displayed.',
        ),
      ).toBeInTheDocument();
      expect(mockUpdate).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

      // both the newly-flagged partner and the one it replaced are updated
      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(2));
    });

    it('does not claim a replacement when nothing was displayed before', async () => {
      renderSection([partner(1), partner(2)]);

      fireEvent.click(toggleYes(2));
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      expect(
        screen.getByText('Partner 2 will be displayed on the public website.'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('Only one partner can be displayed at a time.'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/no longer be displayed/i)).toBeNull();
    });

    it('says no partner will be displayed when the only one is turned off', async () => {
      renderSection([partner(1, { visible_on_public_website: true })]);

      fireEvent.click(
        document.querySelector('#partner-visibility-1-no') as HTMLInputElement,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText('Remove main contact from public website'),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByText(
          'No partner will be displayed on the public website.',
        ),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByText(
          'Partner 1 will no longer be displayed. You can select another partner at any time.',
        ),
      ).toBeInTheDocument();
      expect(within(dialog).queryByText(/replace/i)).toBeNull();
    });

    it('does not warn when the main contact is unchanged', async () => {
      renderSection([
        partner(1, { visible_on_public_website: true }),
        partner(2),
      ]);

      fireEvent.change(
        document.querySelector('#agreement-start-2') as HTMLInputElement,
        { target: { value: '2024-01-01' } },
      );
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      expect(
        screen.queryByText(/will be displayed on the public website/i),
      ).not.toBeInTheDocument();
      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    });
  });

  describe('deleting a partner', () => {
    it('deletes the partner and closes the dialog on confirm', async () => {
      mockDelete.mockResolvedValue(undefined);
      renderSection([partner(1), partner(2)]);

      // the card action and the dialog's confirm share the "Delete" label
      fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

      await waitFor(() =>
        expect(mockDelete).toHaveBeenCalledWith({
          recResourceId: 'REC0002',
          agreementHolderId: 1,
        }),
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
    });

    it('does not delete when the dialog is dismissed', async () => {
      renderSection([partner(1)]);

      fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      expect(mockDelete).not.toHaveBeenCalled();
    });

    it('warns that the website loses its contact when the shown partner goes', async () => {
      renderSection([partner(1, { visible_on_public_website: true })]);

      fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
      const dialog = await screen.findByRole('dialog');

      expect(
        within(dialog).getByText(/no partner will be displayed until you/i),
      ).toBeInTheDocument();
    });

    it('says nothing about the website for a partner that is not shown', async () => {
      renderSection([partner(1)]);

      fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
      const dialog = await screen.findByRole('dialog');

      expect(
        within(dialog).queryByText(/public website/i),
      ).not.toBeInTheDocument();
    });
  });

  describe('saving', () => {
    it('sends only the fields that changed', async () => {
      renderSection([partner(1, { agreementEndDate: '2030-01-01' })]);

      fireEvent.change(
        document.querySelector('#agreement-end-1') as HTMLInputElement,
        { target: { value: '2030-06-01' } },
      );
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(mockUpdate).toHaveBeenCalledWith({
          recResourceId: 'REC0002',
          agreementHolderId: 1,
          dto: { agreementEndDate: '2030-06-01' },
          silent: true,
        }),
      );
    });

    // An emptied date input clears the column, so it goes over the wire as null
    // rather than an empty string.
    it('sends null for a cleared date', async () => {
      renderSection([partner(1, { agreementStartDate: '2024-01-01' })]);

      fireEvent.change(
        document.querySelector('#agreement-start-1') as HTMLInputElement,
        { target: { value: '' } },
      );
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(mockUpdate).toHaveBeenCalledWith(
          expect.objectContaining({ dto: { agreementStartDate: null } }),
        ),
      );
    });

    it('navigates back without calling the API when nothing changed', async () => {
      renderSection([partner(1)]);

      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(mockNavigate).toHaveBeenCalledWith({
          replace: true,
          to: '/rec-resource/REC0002/partners',
        }),
      );
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('stays on the page and notifies when a save fails', async () => {
      mockUpdate.mockRejectedValueOnce(new Error('boom'));
      renderSection([partner(1, { agreementEndDate: '2030-01-01' })]);

      fireEvent.change(
        document.querySelector('#agreement-end-1') as HTMLInputElement,
        { target: { value: '2030-06-01' } },
      );
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() =>
        expect(mockAddErrorNotification).toHaveBeenCalledWith(
          'Some partner changes could not be saved.',
          'savePartners-error',
        ),
      );
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    // Out-of-order dates disable Save rather than failing server-side.
    it('disables Save while a card has an out-of-order date pair', () => {
      renderSection([partner(1, { agreementStartDate: '2030-01-01' })]);

      fireEvent.change(
        document.querySelector('#agreement-end-1') as HTMLInputElement,
        { target: { value: '2020-01-01' } },
      );

      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    });

    it('leaves the page when the header Cancel is used', () => {
      renderSection([partner(1)]);

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(mockNavigate).toHaveBeenCalledWith({
        replace: true,
        to: '/rec-resource/REC0002/partners',
      });
      expect(mockUpdate).not.toHaveBeenCalled();
    });
  });
});
