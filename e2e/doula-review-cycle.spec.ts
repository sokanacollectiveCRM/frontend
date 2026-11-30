import { test, expect } from '@playwright/test';
import {
  fictionalMfaChallenge,
  mockDoulaSignIn,
} from './helpers/mockDoulaSignIn';

test('doula corrects requested changes, resubmits, and admin approves', async ({
  page,
  baseURL,
}) => {
  let role = 'doula';
  let certificate = 'uploaded';
  const profile = {
    id: 'review-doula',
    firstname: 'Maya',
    lastname: 'Rivers',
    email: 'maya@example.com',
    phone_number: '3125550199',
    address: '1 Fictional Way',
    city: 'Chicago',
    state: 'IL',
    country: 'US',
    zip_code: '60601',
    bio: 'Fictional doula bio',
    certifications: [],
    account_status: 'active',
    profile_review_status: 'draft',
    profile_review_reason: null as string | null,
    profile_review_version: 0,
    profile_submitted_at: null as string | null,
  };
  const headers = {
    'access-control-allow-origin': new URL(baseURL!).origin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers':
      'Content-Type, Authorization, X-Session-Token, X-Tenant-Id',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  };
  await page.route('http://localhost:5050/**', async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (req.method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers, body: '' });
    let data: unknown = {
      success: true,
      data: [],
      activities: [],
      records: [],
      documents: [],
    };
    if (path === '/auth/session') data = fictionalMfaChallenge;
    else if (path === '/auth/me')
      data = { ...profile, role, emailVerified: true };
    else if (path.endsWith('/doulas/profile/submit')) {
      profile.profile_review_status = 'submitted';
      profile.profile_review_reason = null;
      profile.profile_review_version++;
      profile.profile_submitted_at = new Date().toISOString();
      data = {
        success: true,
        profile_submitted_at: profile.profile_submitted_at,
      };
    } else if (path.endsWith('/doulas/profile')) {
      if (req.method() === 'PUT') Object.assign(profile, req.postDataJSON());
      data = { success: true, profile };
    } else if (path.endsWith('/doulas/availability'))
      data = { records: [], availabilityStatus: { status: 'available' } };
    else if (path.endsWith('/clients/team/all'))
      data = [{ ...profile, role: 'doula' }];
    else if (path.endsWith('/documents/cert/review'))
      certificate = req.postDataJSON().status;
    else if (path.endsWith('/clients/team/review-doula')) {
      const body = req.postDataJSON();
      expect(body.profile_review_version).toBe(profile.profile_review_version);
      profile.profile_review_version++;
      if (body.review_action === 'changes_requested') {
        profile.profile_review_status = 'changes_requested';
        profile.profile_review_reason = body.review_reason;
      } else {
        expect(certificate).toBe('approved');
        profile.profile_review_status = 'approved';
        expect(profile.account_status).toBe('active');
      }
      data = { ...profile, role: 'doula' };
    } else if (path.endsWith('/documents')) {
      if (req.method() === 'POST') certificate = 'uploaded';
      data = {
        backgroundCheck: { status: 'cleared', setAt: null, setBy: null },
        canManageBackgroundCheck: role === 'admin',
        documents: [
          {
            id: 'cert',
            document_type: 'training_certificate',
            status: certificate,
            file_name: 'test-training.pdf',
            file_path: 'fixture/test-training.pdf',
          },
        ],
      };
    }
    await route.fulfill({ status: 200, headers, json: data });
  });
  await mockDoulaSignIn(page, profile.email);
  await page.goto('/doula-dashboard/profile', {
    waitUntil: 'domcontentloaded',
  });
  await page.getByRole('button', { name: 'Review step', exact: true }).click();
  await expect(
    page.getByText('Waiting for admin review', { exact: true })
  ).toBeVisible();
  role = 'admin';
  await page.goto('/team?review=review-doula', {
    waitUntil: 'domcontentloaded',
  });
  await page
    .getByLabel('Profile change reason')
    .fill('Please explain your training in the bio.');
  await page
    .getByRole('button', {
      name: 'Send profile change request',
      exact: true,
    })
    .click();
  await expect(
    page.getByText('Waiting for the doula to resolve:', { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Approve profile', exact: true })
  ).toBeEnabled();
  await page
    .getByRole('button', { name: 'Reject document', exact: true })
    .click();
  await page
    .getByLabel('Reason for rejecting Doula training certificate')
    .fill('Please upload a readable certificate.');
  await page
    .getByRole('button', { name: 'Send document rejection', exact: true })
    .click();
  await expect.poll(() => certificate).toBe('rejected');
  role = 'doula';
  await page.goto('/doula-dashboard/profile', {
    waitUntil: 'domcontentloaded',
  });
  await page.getByRole('button', { name: 'Review step', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Please explain your training in the bio.'
  );
  await page
    .getByRole('button', { name: 'About you step', exact: true })
    .click();
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click();
  await page
    .getByLabel('About me (bio)')
    .fill('My corrected fictional bio describes my doula training.');
  await expect
    .poll(() => profile.bio)
    .toBe('My corrected fictional bio describes my doula training.');
  await page
    .getByRole('button', { name: 'Documents step', exact: true })
    .click();
  await page
    .getByTestId('document-slot-training_certificate')
    .getByRole('button', { name: 'Replace', exact: true })
    .click();
  const uploadDialog = page.getByRole('dialog');
  await uploadDialog.locator('input[type=file]').setInputFiles({
    name: 'fictional-training.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 fictional fixture'),
  });
  await uploadDialog
    .getByRole('button', { name: 'Upload', exact: true })
    .click();
  await expect(uploadDialog).toBeHidden();
  await page.getByRole('button', { name: 'Review step', exact: true }).click();
  await expect(
    page.getByText('Waiting for admin review', { exact: true })
  ).toBeVisible();
  role = 'admin';
  await page.goto('/team?review=review-doula', {
    waitUntil: 'domcontentloaded',
  });
  await expect(
    page
      .getByRole('dialog')
      .getByText('My corrected fictional bio describes my doula training.', {
        exact: true,
      })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Approve profile', exact: true })
  ).toBeEnabled();
  await page
    .getByRole('button', { name: 'Approve document', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Approve profile', exact: true })
  ).toBeEnabled();
  await page
    .getByRole('button', { name: 'Approve profile', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Profile approved', exact: true })
  ).toBeVisible();
  role = 'doula';
  await page.goto('/doula-dashboard/profile', {
    waitUntil: 'domcontentloaded',
  });
  await page.getByRole('button', { name: 'Review step', exact: true }).click();
  await expect(
    page.getByText('Profile approved', { exact: true })
  ).toBeVisible();
});
