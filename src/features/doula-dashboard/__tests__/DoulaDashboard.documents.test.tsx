import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import DoulaDashboard from '@/features/doula-dashboard/DoulaDashboard';
import { getDoulaDocuments } from '@/api/doulas/doulaService';
vi.mock('@/common/components/user/ProfileDropdown', () => ({
  ProfileDropdown: () => null,
}));
vi.mock('@/api/doulas/doulaService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/doulas/doulaService')>()),
  getDoulaProfile: vi.fn().mockResolvedValue({
    firstname: 'Test',
    lastname: 'Doula',
    address: 'Address',
    city: 'City',
    state: 'IL',
    zip_code: '60601',
    bio: 'Bio',
    phone_number: '3125550199',
    profile_review_status: 'approved',
    date_of_birth: '1990-01-01',
    first_session_completed_at: '2026-11-30T12:00:00Z',
  }),
  getDoulaDocuments: vi.fn(),
}));
beforeEach(() => vi.clearAllMocks());
it('flags missing and rejected required documents at the dashboard top and refreshes after changes', async () => {
  vi.mocked(getDoulaDocuments).mockResolvedValue({
    documents: [
      { documentType: 'w9', status: 'rejected' },
      { documentType: 'training_certificate', status: 'rejected' },
    ] as never,
    backgroundCheck: { status: 'not_cleared', setAt: null, setBy: null },
    completeness: { can_be_active: false } as never,
  });
  render(
    <MemoryRouter>
      <DoulaDashboard />
    </MemoryRouter>
  );
  expect(await screen.findByText(/Upload or replace:/)).toHaveTextContent(
    /Doula training certificate/
  );
  expect(screen.getByText(/Upload or replace:/)).not.toHaveTextContent(
    /W-9|Direct deposit/i
  );
  expect(
    screen.getByText(/HR manages background check clearance/)
  ).toBeInTheDocument();
  expect(
    screen.getByRole('link', { name: 'Review Documents' })
  ).toHaveAttribute(
    'href',
    '/doula-dashboard/profile?step=documents#profile-step-heading'
  );
  await waitFor(() =>
    expect(
      screen.getByRole('progressbar', { name: 'Profile setup progress' })
    ).toHaveAttribute('aria-valuenow', '77')
  );
  expect(screen.getByText(/10 of 13 required/)).toBeVisible();
  expect(screen.queryByText(/liability insurance/i)).not.toBeInTheDocument();
  vi.mocked(getDoulaDocuments).mockResolvedValue({
    documents: ['training_certificate'].map((documentType) => ({
      documentType,
      status: 'approved',
    })) as never,
    backgroundCheck: { status: 'cleared', setAt: null, setBy: null },
    completeness: { can_be_active: true } as never,
  });
  fireEvent(window, new Event('doula-documents-changed'));
  await waitFor(() =>
    expect(
      screen.queryByText('Required documents need attention')
    ).not.toBeInTheDocument()
  );
  expect(
    screen.getByRole('progressbar', { name: 'Profile setup progress' })
  ).toHaveAttribute('aria-valuenow', '100');
  expect(screen.getByText(/13 of 13 required/)).toBeVisible();
  expect(screen.getByText(/profile, background check/i)).toBeVisible();
});
it('shows a retry path if document status cannot be loaded', async () => {
  vi.mocked(getDoulaDocuments).mockRejectedValue(new Error('offline'));
  render(
    <MemoryRouter>
      <DoulaDashboard />
    </MemoryRouter>
  );
  expect(
    await screen.findByText(/couldn’t check your documents/)
  ).toBeInTheDocument();
});
