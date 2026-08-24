import path from 'path';
import fs from 'fs';
import { Page } from '@playwright/test';

export interface Credentials {
  email: string;
  password: string;
}

export function authStatePathFor(userKey: string): string {
  return path.join(process.cwd(), 'playwright', '.auth', `${userKey}.json`);
}

/**
 * Logs into the app via /signin and waits for redirect off the signin page.
 * Saves the resulting storage state to `authStatePath` so subsequent runs
 * (or other pages/contexts) can reuse the session without logging in again.
 */
export async function loginToApp(
  page: Page,
  credentials: Credentials,
  authStatePath: string
): Promise<void> {
  if (!credentials.email || !credentials.password) {
    throw new Error(
      'Email/password kosong. Isi kredensial untuk user ini di file .env (lihat .env.example).'
    );
  }

  await page.goto('/signin', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => {});

  // The email field is a Material-UI TextField with no name/id/type="email"
  // — only its <label>"Email"</label> distinguishes it from other text
  // inputs, so it's matched via the MUI form-control wrapper that contains
  // that label text. The generic patterns are kept as a fallback in case
  // the markup changes or this runs against a differently-built form.
  const emailInput = page.locator(
    '.MuiFormControl-root:has-text("Email") input, input[type="email"], input[name="email"], input#email, input[name="username"]'
  ).first();
  const passwordInput = page.locator(
    'input[type="password"], input[name="password"], input#password'
  ).first();

  await emailInput.waitFor({ state: 'visible', timeout: 15_000 });
  await emailInput.fill(credentials.email);
  await passwordInput.fill(credentials.password);

  // Submit button starts disabled until both fields are filled; Playwright's
  // click() auto-waits for it to become enabled before clicking.
  const submitButton = page.locator(
    'button[type="submit"], button:has-text("Login"), button:has-text("Masuk"), button:has-text("Sign in")'
  ).first();

  await Promise.all([
    page.waitForURL((url) => url.pathname === '/' || url.pathname === '', {
      timeout: 20_000,
    }).catch(() => {
      // Some apps redirect to a different landing route; fall back to a
      // generic "left the signin page" check below instead of failing hard.
    }),
    submitButton.click(),
  ]);

  if (page.url().includes('/signin')) {
    // Give the app a bit more time in case redirect is delayed (e.g. after
    // an async session check), then verify again.
    await page.waitForURL((url) => !url.pathname.startsWith('/signin'), {
      timeout: 15_000,
    });
  }

  await page.waitForLoadState('networkidle').catch(() => {});

  const authDir = path.dirname(authStatePath);
  if (!fs.existsSync(authDir)) {
    fs.mkdirSync(authDir, { recursive: true });
  }
  await page.context().storageState({ path: authStatePath });
}

export function hasSavedAuthState(authStatePath: string): boolean {
  return fs.existsSync(authStatePath);
}
