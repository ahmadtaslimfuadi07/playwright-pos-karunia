import path from 'path';
import fs from 'fs';
import { Browser, BrowserContext, Page } from '@playwright/test';

import { loginToApp, authStatePathFor } from '../auth/login';
import { USER_PROFILES, credentialsFor, hasCredentials } from '../auth/users';
import { Scenario, ScenarioAction, ScenarioStep } from './types';

export interface StepResult {
  step: ScenarioStep;
  index: number;
  screenshotPath: string | null;
  actionLog: string[];
  error?: string;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function describeAction(action: ScenarioAction): string {
  switch (action.type) {
    case 'fill':
      return action.label ?? `Isi "${action.selector}" dengan "${action.value}"`;
    case 'click':
      return action.label ?? `Klik "${action.selector}"`;
    case 'select':
      return action.label ?? `Pilih "${action.value}" pada "${action.selector}"`;
    case 'check':
      return action.label ?? `Centang "${action.selector}"`;
    case 'upload':
      return action.label ?? `Upload file "${action.filePath}" ke "${action.selector}"`;
    case 'waitFor':
      return `Menunggu elemen "${action.selector}" muncul`;
    case 'waitForTimeout':
      return `Menunggu ${action.ms}ms`;
    case 'note':
      return action.text;
  }
}

async function runAction(page: Page, action: ScenarioAction): Promise<void> {
  switch (action.type) {
    case 'fill':
      await page.locator(action.selector).first().fill(action.value);
      return;
    case 'click':
      await page.locator(action.selector).first().click();
      return;
    case 'select':
      await page.locator(action.selector).first().selectOption(action.value);
      return;
    case 'check':
      await page.locator(action.selector).first().check();
      return;
    case 'upload':
      await page.locator(action.selector).first().setInputFiles(action.filePath);
      return;
    case 'waitFor':
      await page.waitForSelector(action.selector, { timeout: 15_000 });
      return;
    case 'waitForTimeout':
      await page.waitForTimeout(action.ms);
      return;
    case 'note':
      return;
  }
}

async function getOrCreateUserContext(
  browser: Browser,
  appUrl: string,
  userKey: string,
  contexts: Map<string, { context: BrowserContext; page: Page }>
): Promise<{ context: BrowserContext; page: Page } | { error: string }> {
  const existing = contexts.get(userKey);
  if (existing) return existing;

  const profile = USER_PROFILES.find((p) => p.key === userKey);
  if (!profile) {
    return { error: `Tidak ada user dengan key "${userKey}" di src/auth/users.ts` };
  }
  if (!hasCredentials(profile)) {
    return { error: `Kredensial ${profile.emailEnv}/${profile.passwordEnv} belum diisi di .env` };
  }

  const authStatePath = authStatePathFor(profile.key);
  const context = await browser.newContext({ baseURL: appUrl });
  const loginPage = await context.newPage();
  await loginToApp(loginPage, credentialsFor(profile), authStatePath);

  const entry = { context, page: loginPage };
  contexts.set(userKey, entry);
  return entry;
}

export async function runScenario(
  browser: Browser,
  scenario: Scenario,
  appUrl: string,
  outputDir: string
): Promise<StepResult[]> {
  const screenshotsDir = path.join(outputDir, 'screenshots');
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const contexts = new Map<string, { context: BrowserContext; page: Page }>();
  const results: StepResult[] = [];

  let index = 0;
  for (const step of scenario.steps) {
    index++;
    console.log(`-> Langkah ${index}: ${step.title} (user: ${step.user})`);

    const entry = await getOrCreateUserContext(browser, appUrl, step.user, contexts);
    if ('error' in entry) {
      console.log(`  ! ${entry.error}`);
      results.push({ step, index, screenshotPath: null, actionLog: [], error: entry.error });
      continue;
    }

    const { page } = entry;
    const actionLog: string[] = [];

    try {
      if (step.route) {
        await page.goto(step.route, { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle').catch(() => {});
      }

      if (step.waitForSelector) {
        await page.waitForSelector(step.waitForSelector, { timeout: 15_000 }).catch(() => {
          console.log(`  ! waitForSelector timed out untuk langkah "${step.title}"`);
        });
      }

      for (const action of step.actions ?? []) {
        actionLog.push(describeAction(action));
        await runAction(page, action);
      }

      let screenshotPath: string | null = null;
      if (step.screenshot !== false) {
        const fileName = `${String(index).padStart(2, '0')}-${slugify(step.title)}.png`;
        const filePath = path.join(screenshotsDir, fileName);
        await page.waitForTimeout(500);
        await page.screenshot({ path: filePath, fullPage: true });
        screenshotPath = `screenshots/${fileName}`;
      }

      results.push({ step, index, screenshotPath, actionLog });
    } catch (err) {
      const message = (err as Error).message;
      console.log(`  ! Langkah "${step.title}" gagal: ${message}`);
      results.push({ step, index, screenshotPath: null, actionLog, error: message });
    }
  }

  for (const { context } of contexts.values()) {
    await context.close();
  }

  return results;
}
