import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DocumentsTab from '@/features/doula-dashboard/components/DocumentsTab';

vi.mock('@/features/medicaid-credentialing/api', () => ({
  fetchDoulaCredentialing: vi.fn().mockResolvedValue({
    medicaid_ready: false,
    reasons: [],
    gender_options: [],
    medicaid_gender: null,
  }),
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock('@/api/doulas/doulaService', async () => {
  const actual = await vi.importActual<
    typeof import('@/api/doulas/doulaService')
  >('@/api/doulas/doulaService');
  return {
    ...actual,
    getDoulaDocuments: vi.fn(),
    uploadDocument: vi.fn(),
    deleteDoulaDocument: vi.fn(),
    updateDoulaDocumentMetadata: vi.fn(),
  };
});

import { getDoulaDocuments } from '@/api/doulas/doulaService';

const mockGetDoulaDocuments = vi.mocked(getDoulaDocuments);

describe('DocumentsTab Oct 21 document set', () => {
  beforeEach(() => {
    mockGetDoulaDocuments.mockResolvedValue({
      documents: [
        {
          id: 'historic-w9',
          documentType: 'w9',
          fileName: 'fictional-w9.pdf',
          status: 'uploaded',
        },
        {
          id: 'historic-deposit',
          documentType: 'direct_deposit_form',
          fileName: 'fictional-deposit.pdf',
          status: 'uploaded',
        },
      ] as never,
      completeness: {
        total_required: 1,
        total_complete: 0,
        missing_types: ['training_certificate'],
        has_all_required_documents: false,
        can_be_active: false,
        items: [
          {
            document_type: 'training_certificate',
            status: 'missing',
          },
        ],
      },
    });
  });

  it('shows the training certificate, optional uploads, and the Medicaid note', async () => {
    render(<DocumentsTab />);

    expect(
      await screen.findByText('Doula training certificate')
    ).toBeInTheDocument();
    expect(screen.getByText('Liability insurance')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Collected for Medicaid rosters. Matching rules are pending.'
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText('Illinois Medicaid certification')
    ).toBeInTheDocument();
    expect(screen.getByText('Miscellaneous documents')).toBeInTheDocument();

    expect(screen.getByTestId('profile-documents-grid')).toHaveClass(
      'divide-y'
    );
    expect(
      screen
        .getAllByRole('button', { name: 'Upload', exact: true })
        .every((button) => button.getAttribute('type') === 'button')
    ).toBe(true);
    expect(screen.getAllByText('Required')).toHaveLength(1);
    expect(screen.getAllByText('Optional')).toHaveLength(7);
    const training = screen.getByTestId('document-slot-training_certificate');
    expect(within(training).getByText('Required')).toBeInTheDocument();
    for (const label of [
      'Liability insurance',
      'Illinois Medicaid certification',
      'Miscellaneous documents',
      'CPR',
      'HIPAA',
    ]) {
      const title = screen.getByText(label);
      const slot = title.closest('[data-testid]')! as HTMLElement;
      expect(
        within(slot).queryByText('Required', { exact: true })
      ).not.toBeInTheDocument();
    }

    expect(
      screen.getByText(
        'Your W-9 and direct deposit will be set up through Gusto.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByTestId('document-slot-w9')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('document-slot-direct_deposit_form')
    ).not.toBeInTheDocument();
    expect(screen.queryByText('fictional-w9.pdf')).not.toBeInTheDocument();
    expect(screen.queryByText('fictional-deposit.pdf')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('document-slot-background_check')
    ).not.toBeInTheDocument();
    for (const type of ['siu_med_certificate', 'impact_approval_letter']) {
      const slot = screen.getByTestId('document-slot-' + type);
      expect(within(slot).getByText('Optional')).toBeInTheDocument();
    }
  });

  it.each([
    ['uploaded', 'Pending review'],
    ['pending', 'Pending review'],
    ['approved', 'Approved'],
    ['rejected', 'Rejected'],
  ] as const)(
    'shows the certificate review status after it is %s',
    async (status, label) => {
      mockGetDoulaDocuments.mockResolvedValueOnce({
        documents: [
          {
            id: 'training',
            documentType: 'training_certificate',
            fileName: 'training-certificate.pdf',
            fileUrl: null,
            fileSize: 1024,
            uploadedAt: '2026-12-08T12:00:00Z',
            status,
          },
        ],
      });
      render(<DocumentsTab />);

      const training = within(
        await screen.findByTestId('document-slot-training_certificate')
      );
      expect(training.getByText(label)).toBeInTheDocument();
      expect(training.queryByText('Required')).not.toBeInTheDocument();
      expect(
        training.getByRole('button', { name: 'Replace' })
      ).toBeInTheDocument();
    }
  );
});
