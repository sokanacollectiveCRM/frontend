import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfileTab from './ProfileTab';

const { getProfile, getDocuments, updateProfile, submit } = vi.hoisted(() => ({
  getProfile: vi.fn(),
  getDocuments: vi.fn(),
  updateProfile: vi.fn(),
  submit: vi.fn(),
}));
vi.mock('@/api/doulas/doulaService', async (load) => ({
  ...(await load<typeof import('@/api/doulas/doulaService')>()),
  getDoulaProfile: getProfile,
  getDoulaDocuments: getDocuments,
  updateDoulaProfile: updateProfile,
  submitDoulaProfile: submit,
}));

const fictional = {
  id: 'test-doula',
  firstname: 'Jordan',
  lastname: 'Testdoula',
  email: 'doula@example.test',
  phone: '2025550100',
  bio: 'Fictional profile',
  address: '1 Test Street',
  city: 'Test City',
  state: 'IL',
  country: 'US',
  zip_code: '00000',
  pronouns: 'they/them',
  race_ethnicity: ['white'],
  languages_other_than_english: ['Spanish'],
  date_of_birth: '1990-01-01',
  profile_review_status: 'draft',
  account_status: 'pending',
};

function show(step = 'about') {
  render(
    <MemoryRouter initialEntries={['/doula-dashboard/profile?step=' + step]}>
      <ProfileTab />
    </MemoryRouter>
  );
}

describe('Round 2 profile setup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getProfile.mockResolvedValue({ ...fictional });
    getDocuments.mockResolvedValue({ documents: [] });
  });

  it('welcomes an incomplete doula on the first session and shows missing items near submission', async () => {
    getProfile.mockResolvedValue({ ...fictional, date_of_birth: '' });
    show();
    expect(
      await screen.findByText('Welcome to your Doula Dashboard!')
    ).toBeVisible();
    expect(
      screen.queryByText(/Required documents need attention/)
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Submit for Review' })
    ).toBeDisabled();
    expect(
      screen.getByText(/Needed before submitting: Birthday/)
    ).toBeVisible();
  });

  it('shows the missing document notice on a return visit', async () => {
    getProfile.mockResolvedValue({
      ...fictional,
      first_session_completed_at: '2026-11-30T12:00:00Z',
    });
    show();
    expect(
      await screen.findByText(/Required documents need attention/)
    ).toBeVisible();
    expect(
      screen.queryByText('Welcome to your Doula Dashboard!')
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Review Documents' })
    ).toBeVisible();
  });

  it('saves a draft without submitting', async () => {
    updateProfile.mockResolvedValue({ ...fictional, phone: '2025550101' });
    show();
    await screen.findByText('Welcome to your Doula Dashboard!');
    fireEvent.change(screen.getByLabelText('Phone'), {
      target: { value: '2025550101' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Progress' }));
    await waitFor(() =>
      expect(updateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ phone: '2025550101' }),
        { autosave: true }
      )
    );
    expect(submit).not.toHaveBeenCalled();
  });

  it('shows the completion message and pending review after explicit submission', async () => {
    getDocuments.mockResolvedValue({
      documents: [{ documentType: 'training_certificate', status: 'uploaded' }],
    });
    submit.mockImplementation(async () => {
      getProfile.mockResolvedValue({
        ...fictional,
        profile_review_status: 'pending',
      });
    });
    show('review');
    expect(
      await screen.findByText('Your Profile Setup Is Complete!')
    ).toBeVisible();
    const button = screen.getByRole('button', { name: 'Submit for Review' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(
      await screen.findByText('Profile Status: Pending Review')
    ).toBeVisible();
  });

  it('keeps the scheduling link and moves availability controls out of the wizard', async () => {
    show('scheduling');
    expect(await screen.findByLabelText('Scheduling Link')).toBeVisible();
    expect(
      screen.queryByLabelText('Availability Status')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText('Availability Note')
    ).not.toBeInTheDocument();
  });
});
