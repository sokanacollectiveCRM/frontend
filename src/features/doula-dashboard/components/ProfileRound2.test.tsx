import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';

import { getDoulaDocuments, getDoulaProfile } from '@/api/doulas/doulaService';
import DoulaDashboard from '../DoulaDashboard';

vi.mock('@/api/doulas/doulaService', async (load) => ({
  ...(await load<typeof import('@/api/doulas/doulaService')>()),
  getDoulaProfile: vi.fn(),
  getDoulaDocuments: vi.fn(),
}));
vi.mock('@/common/components/user/ProfileDropdown', () => ({
  ProfileDropdown: () => null,
}));

const fictional = {
  id: 'test-doula',
  firstname: 'Jordan',
  lastname: 'Testdoula',
  email: 'doula@example.test',
  profile_review_status: 'draft',
} as Awaited<ReturnType<typeof getDoulaProfile>>;

beforeEach(() => {
  vi.mocked(getDoulaDocuments).mockResolvedValue({ documents: [] });
});

it('welcomes a new doula while the profile and documents are incomplete', async () => {
  vi.mocked(getDoulaProfile).mockResolvedValue(fictional);
  render(
    <MemoryRouter>
      <DoulaDashboard />
    </MemoryRouter>
  );
  expect(
    await screen.findByText('Welcome to your Doula Dashboard!')
  ).toBeVisible();
  expect(
    screen.queryByText('Required documents need attention')
  ).not.toBeInTheDocument();
});

it('shows the outstanding profile and required documents on a return visit', async () => {
  vi.mocked(getDoulaProfile).mockResolvedValue({
    ...fictional,
    first_session_completed_at: '2026-11-30T12:00:00Z',
  });
  render(
    <MemoryRouter>
      <DoulaDashboard />
    </MemoryRouter>
  );
  expect(
    await screen.findByText('Required documents need attention')
  ).toBeVisible();
  expect(
    screen.getByRole('link', { name: 'Review Documents' })
  ).toHaveAttribute('href', expect.stringContaining('step=documents'));
});
