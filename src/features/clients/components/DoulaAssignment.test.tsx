import {
  assignDoula,
  fetchAssignedDoulas,
  fetchAvailableDoulas,
  type AssignedDoula,
} from '@/api/clients/doulaAssignments';
import { fetchMatchingCredentials } from '@/features/medicaid-credentialing/api';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { DoulaAssignment } from './DoulaAssignment';

vi.mock('@/api/clients/doulaAssignments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/clients/doulaAssignments')>()),
  assignDoula: vi.fn(),
  fetchAssignedDoulas: vi.fn(),
  fetchAvailableDoulas: vi.fn(),
}));

vi.mock('@/features/medicaid-credentialing/api', () => ({
  fetchMatchingCredentials: vi.fn(),
}));

it('requires assignment services, sends them with the role and shows them after reopening', async () => {
  const user = userEvent.setup();
  const doula = {
    id: 'qa-doula',
    firstname: 'Riley',
    lastname: 'QA Doula',
    email: 'riley@example.test',
  };
  const assignments: AssignedDoula[] = [];
  vi.mocked(fetchAvailableDoulas).mockResolvedValue([doula]);
  vi.mocked(fetchMatchingCredentials).mockResolvedValue({
    medicaid: false,
    candidates: [],
  });
  vi.mocked(fetchAssignedDoulas).mockImplementation(async () => [
    ...assignments,
  ]);
  vi.mocked(assignDoula).mockImplementation(
    async (_clientId, doulaId, options) => {
      assignments.push({
        id: 'qa-assignment',
        doulaId,
        assignedAt: '2026-12-17T12:00:00Z',
        status: 'active',
        role: options?.role,
        services: options?.services,
        doula,
      });
    }
  );

  const { unmount } = render(
    <DoulaAssignment clientId='qa-client' canAssign />
  );
  await user.click(
    await screen.findByRole('combobox', { name: 'Select doula' })
  );
  await user.click(screen.getByRole('option', { name: /riley qa doula/i }));

  const assign = screen.getByRole('button', { name: 'Assign' });
  expect(assign).toBeDisabled();
  expect(assignDoula).not.toHaveBeenCalled();
  await user.click(screen.getByRole('checkbox', { name: 'Labor Support' }));
  await user.click(
    screen.getByRole('checkbox', { name: 'Perinatal Education' })
  );
  expect(assign).toBeEnabled();
  await user.click(assign);
  await waitFor(() => {
    expect(assignDoula).toHaveBeenCalledWith('qa-client', 'qa-doula', {
      role: 'primary',
      services: ['Labor Support', 'Perinatal Education'],
    });
  });
  expect(
    await screen.findByText('Labor Support, Perinatal Education')
  ).toBeVisible();

  unmount();
  render(<DoulaAssignment clientId='qa-client' canAssign />);
  expect(await screen.findByText('Riley QA Doula')).toBeVisible();
  expect(screen.getByText('Labor Support, Perinatal Education')).toBeVisible();
});
