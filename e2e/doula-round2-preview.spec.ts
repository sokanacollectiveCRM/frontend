import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test, type Page, type Route } from '@playwright/test';

test.skip(
  process.env.ROUND2_PLAYWRIGHT_PREVIEW !== 'true',
  'Run with the Round 2 preview configuration.'
);

const frontend = 'http://localhost:3001';
const cors = {
  'access-control-allow-origin': frontend,
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers':
    'content-type,x-profile-autosave,x-sokana-tenant,x-tenant-slug',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
};
const fictional = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'jordan@example.test',
  firstname: 'Jordan',
  lastname: 'Testdoula',
  fullName: 'Jordan Testdoula',
  role: 'doula',
  emailVerified: true,
  account_status: 'pending',
  profile_review_status: 'draft',
  first_session_completed_at: null as string | null,
  phone: '2025550100',
  address: '1 Test Street',
  city: 'Test City',
  state: 'IL',
  country: 'US',
  zip_code: '00000',
  bio: 'Fictional profile for the local browser preview.',
  pronouns: 'they/them',
  date_of_birth: '',
  race_ethnicity: ['white'],
  languages_other_than_english: ['Spanish'],
};

async function preview(
  page: Page,
  role: string,
  handler: (route: Route, path: string) => Promise<boolean>
) {
  await page.addInitScript(
    ({ uid, email }) => {
      const apiKey = 'round2-fictional-browser-test';
      localStorage.setItem(
        'firebase:authUser:' + apiKey + ':[DEFAULT]',
        JSON.stringify({
          uid,
          email,
          emailVerified: true,
          providerData: [],
          isAnonymous: false,
          stsTokenManager: {
            accessToken: 'fictional-access-token',
            refreshToken: 'fictional-refresh-token',
            expirationTime: Date.now() + 3_600_000,
          },
          apiKey,
          appName: '[DEFAULT]',
        })
      );
    },
    { uid: fictional.id, email: fictional.email }
  );
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          ...cors,
          'access-control-allow-headers':
            route.request().headers()['access-control-request-headers'] ??
            cors['access-control-allow-headers'],
        },
      });
      return;
    }
    if (
      url.hostname === 'identitytoolkit.googleapis.com' &&
      url.pathname.endsWith('accounts:lookup')
    ) {
      await json(route, {
        users: [
          {
            localId: fictional.id,
            email: fictional.email,
            emailVerified: true,
            providerUserInfo: [],
          },
        ],
      });
      return;
    }
    if (url.pathname === '/auth/me') {
      await json(route, { ...fictional, role });
      return;
    }
    if (await handler(route, url.pathname)) return;
    if (url.origin !== frontend) {
      await route.abort();
      return;
    }
    if (url.pathname.startsWith('/assets/')) {
      const name = url.pathname.split('/').at(-1)!;
      await route.fulfill({ path: resolve('dist/assets', name) });
      return;
    }
    if (route.request().resourceType() === 'document') {
      const html = await readFile(resolve('dist/index.html'), 'utf-8');
      await route.fulfill({ contentType: 'text/html', body: html });
      return;
    }
    await route.fulfill({ status: 404, body: '' });
  });
}

async function json(route: Route, value: unknown, status = 200) {
  await route.fulfill({ headers: cors, status, json: value });
}

async function caption(page: Page, message: string) {
  await page.evaluate((text) => {
    let element = document.getElementById('round2-test-caption');
    if (!element) {
      element = document.createElement('div');
      element.id = 'round2-test-caption';
      element.style.cssText =
        'position:fixed;z-index:2147483647;left:20px;bottom:20px;background:#133d3a;color:white;padding:12px 16px;border-radius:8px;font:16px sans-serif;pointer-events:none';
      document.body.appendChild(element);
    }
    element.textContent = text;
  }, message);
  await page.waitForTimeout(1400);
}

test('first visit, document anchor, draft save and explicit submission', async ({
  page,
}) => {
  let profile = { ...fictional };
  let documents: Array<Record<string, unknown>> = [];
  let submissions = 0;
  await preview(page, 'doula', async (route, path) => {
    const method = route.request().method();
    if (path === '/api/doulas/profile') {
      if (method === 'PUT')
        profile = { ...profile, ...route.request().postDataJSON() };
      await json(route, { success: true, profile });
    } else if (path === '/api/doulas/profile/submit') {
      submissions += 1;
      profile.profile_review_status = 'pending';
      await json(route, { success: true });
    } else if (path === '/api/doulas/documents') {
      if (method === 'POST') {
        documents = [
          {
            id: 'fictional-training',
            documentType: 'training_certificate',
            fileName: 'fictional-certificate.png',
            status: 'uploaded',
            uploadedAt: '2026-11-30T12:00:00Z',
          },
        ];
        await json(route, { success: true, document: documents[0] }, 201);
      } else {
        await json(route, {
          documents,
          completeness: {
            total_required: 1,
            total_complete: 0,
            can_be_active: false,
            items: [],
          },
        });
      }
    } else if (path === '/api/doulas/profile/credentialing') {
      await json(route, {
        medicaid_ready: false,
        reasons: ['SIU Med certificate not on file'],
        gender_options: ['Female', 'Male', 'Unspecified'],
        medicaid_gender: null,
      });
    } else return false;
    return true;
  });
  await page.goto('/doula-dashboard/profile');
  await expect(
    page.getByRole('heading', { name: 'Welcome to your Doula Dashboard!' })
  ).toBeVisible();
  await expect(page.getByText(/Required documents need attention/)).toHaveCount(
    0
  );
  await caption(page, 'First login shows welcome, with no orange warnings');

  await page.getByLabel('Birthday').fill('1990-01-01');
  await page.getByRole('button', { name: 'Save Progress' }).click();
  await expect.poll(() => profile.date_of_birth).toBe('1990-01-01');
  await expect(
    page.getByRole('button', { name: 'Submit for Review' })
  ).toBeDisabled();
  expect(submissions).toBe(0);
  await caption(page, 'Save Progress keeps the profile in draft');

  profile.first_session_completed_at = '2026-11-30T12:00:00Z';
  await page.reload();
  await expect(
    page.getByText(/Required documents need attention/)
  ).toBeVisible();
  await caption(page, 'Return visit shows incomplete items');
  await page.getByRole('button', { name: 'Review Documents' }).click();
  await expect(page.locator('#required-documents')).toBeFocused();
  await expect(
    page.getByText('Certifications & trainings', { exact: true })
  ).toBeVisible();
  await caption(page, 'Review Documents scrolls to the Documents step');

  const certificate = page.locator('#required-document-training_certificate');
  await certificate
    .getByRole('button', { name: 'Upload', exact: true })
    .click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'fictional-certificate.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==',
      'base64'
    ),
  });
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Upload', exact: true })
    .click();
  await expect(certificate.getByText('Uploaded, pending review')).toBeVisible();
  await expect(certificate.getByText('Required', { exact: true })).toHaveCount(
    0
  );
  await caption(page, 'The uploaded certificate is pending review');

  await page.getByRole('link', { name: '7. Review' }).click();
  await expect(page.getByText('Your Profile Setup Is Complete!')).toBeVisible();
  await page.getByRole('button', { name: 'Submit for Review' }).click();
  await expect(page.getByText('Profile Status: Pending Review')).toBeVisible();
  expect(submissions).toBe(1);
  await caption(page, 'Submit for Review moves the profile to Pending Review');
});
