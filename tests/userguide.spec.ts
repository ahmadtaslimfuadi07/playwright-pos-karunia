import path from 'path';
import fs from 'fs';
import { test } from '@playwright/test';

import { loginToApp, authStatePathFor } from '../src/auth/login';
import { USER_PROFILES, credentialsFor, hasCredentials } from '../src/auth/users';
import { PAGE_MAP } from '../src/pages/pageMap';
import { capturePageGuide, generateMarkdown, GuideSection } from '../src/guides/captureGuide';
import { generateHtml } from '../src/utils/htmlGenerator';

const APP_NAME = 'FE Esteh Loyalty POS Console';
const OUTPUT_ROOT = path.join(process.cwd(), 'output');

for (const profile of USER_PROFILES) {
  test.describe.serial(`User guide generation - ${profile.label}`, () => {
    test.skip(!hasCredentials(profile), `${profile.emailEnv}/${profile.passwordEnv} not set in .env`);

    const authStatePath = authStatePathFor(profile.key);
    const outputDir = path.join(OUTPUT_ROOT, profile.key);

    test('login and save session', async ({ page }) => {
      await loginToApp(page, credentialsFor(profile), authStatePath);
    });

    test('capture all pages and build guide', async ({ browser }) => {
      const screenshotsDir = path.join(outputDir, 'screenshots');
      fs.mkdirSync(screenshotsDir, { recursive: true });

      const context = await browser.newContext({ storageState: authStatePath });
      const page = await context.newPage();

      const sections: GuideSection[] = [];
      for (const pageConfig of PAGE_MAP) {
        const section = await capturePageGuide(page, pageConfig, screenshotsDir);
        sections.push(section);
      }

      await context.close();

      const markdown = generateMarkdown(sections, `${APP_NAME} — ${profile.label}`);
      fs.writeFileSync(path.join(outputDir, 'user-guide.md'), markdown, 'utf-8');

      const html = generateHtml(markdown, `User Guide - ${profile.label}`);
      fs.writeFileSync(path.join(outputDir, 'user-guide.html'), html, 'utf-8');
    });
  });
}
