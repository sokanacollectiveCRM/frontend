import type { Page } from '@playwright/test';

export const fictionalMfaChallenge = {
  mfaRequired: true,
  challengeId: 'fictional-challenge',
};

export async function mockDoulaSignIn(page: Page, email: string) {
  const uid = 'fictional-doula-login';
  const now = Math.floor(Date.now() / 1000);
  const token =
    [
      { alg: 'none' },
      {
        sub: uid,
        user_id: uid,
        email,
        email_verified: true,
        aud: 'example',
        iss: 'https://securetoken.google.com/example',
        iat: now,
        auth_time: now,
        exp: now + 3600,
        firebase: { sign_in_provider: 'password' },
      },
    ]
      .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
      .join('.') + '.fictional';

  await page.route('https://identitytoolkit.googleapis.com/**', (route) => {
    const lookup = route.request().url().includes('accounts:lookup');
    return route.fulfill({
      json: lookup
        ? {
            users: [
              {
                localId: uid,
                email,
                emailVerified: true,
                providerUserInfo: [
                  { providerId: 'password', email, federatedId: email },
                ],
              },
            ],
          }
        : {
            localId: uid,
            email,
            idToken: token,
            refreshToken: 'fictional-refresh',
            expiresIn: '3600',
          },
    });
  });
  await page.route('https://securetoken.googleapis.com/**', (route) =>
    route.fulfill({
      json: {
        id_token: token,
        access_token: token,
        refresh_token: 'fictional-refresh',
        expires_in: '3600',
        user_id: uid,
      },
    })
  );

  await page.goto('/login?next=%2Fdoula-dashboard%2Fprofile', {
    waitUntil: 'domcontentloaded',
  });
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('fictional-password');
  await page.getByRole('button', { name: 'Log In', exact: true }).click();
  await page.getByLabel('Verification code').fill('123456');
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/doula-dashboard'));
}
