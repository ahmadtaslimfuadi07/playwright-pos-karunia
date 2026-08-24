import path from 'path';
import fs from 'fs';
import { chromium, Browser } from '@playwright/test';
import dotenv from 'dotenv';

import { loginToApp, authStatePathFor } from '../src/auth/login';
import { USER_PROFILES, UserProfile, credentialsFor, hasCredentials } from '../src/auth/users';
import { PAGE_MAP, PageConfig } from '../src/pages/pageMap';
import { capturePageGuide, generateMarkdown, GuideSection } from '../src/guides/captureGuide';
import { generateHtml } from '../src/utils/htmlGenerator';

dotenv.config();

const APP_URL = process.env.APP_URL || 'http://localhost:5011';
const APP_NAME = 'FE Esteh Loyalty POS Console';
const OUTPUT_ROOT = path.join(process.cwd(), 'output');

function parseArgs(): { route?: string; user?: string } {
  const args = process.argv.slice(2);
  const routeArg = args.find((a) => a.startsWith('--route='));
  const userArg = args.find((a) => a.startsWith('--user='));
  return {
    route: routeArg ? routeArg.split('=').slice(1).join('=') : undefined,
    user: userArg ? userArg.split('=').slice(1).join('=') : undefined,
  };
}

function outputDirFor(profile: UserProfile): string {
  return path.join(OUTPUT_ROOT, profile.key);
}

async function generateForProfile(
  browser: Browser,
  profile: UserProfile,
  pagesToCapture: PageConfig[],
  singleRoute?: string
): Promise<{ skippedCount: number } | null> {
  if (!hasCredentials(profile)) {
    console.log(`\n=== ${profile.label} ===`);
    console.log(`  Dilewati: ${profile.emailEnv}/${profile.passwordEnv} belum diisi di .env`);
    return null;
  }

  console.log(`\n=== ${profile.label} (${profile.key}) ===`);

  const outputDir = outputDirFor(profile);
  const screenshotsDir = path.join(outputDir, 'screenshots');
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const authStatePath = authStatePathFor(profile.key);

  console.log(`Logging in as ${profile.label} ...`);
  const loginContext = await browser.newContext({ baseURL: APP_URL });
  const loginPage = await loginContext.newPage();
  await loginToApp(loginPage, credentialsFor(profile), authStatePath);
  await loginContext.close();
  console.log('Login successful, session saved.');

  const context = await browser.newContext({
    baseURL: APP_URL,
    viewport: { width: 1440, height: 900 },
    storageState: authStatePath,
  });
  const page = await context.newPage();

  const sections: GuideSection[] = [];
  const skippedLog: string[] = [];

  for (const pageConfig of pagesToCapture) {
    const section = await capturePageGuide(page, pageConfig, screenshotsDir);
    sections.push(section);
    if (section.skipped) {
      skippedLog.push(`${pageConfig.module} / ${pageConfig.name} (${pageConfig.route}): ${section.skipReason}`);
    }
  }

  await context.close();

  let allSections = sections;
  if (singleRoute) {
    const existingMap = new Map<string, GuideSection>();
    for (const p of PAGE_MAP) {
      existingMap.set(p.route, {
        route: p.route,
        name: p.name,
        module: p.module,
        description: p.description,
        screenshotPath: null,
        buttons: [],
        skipped: true,
        skipReason: 'Not captured in this run',
      });
    }
    for (const s of sections) existingMap.set(s.route, s);
    allSections = PAGE_MAP.map((p) => existingMap.get(p.route)!);
  }

  const markdown = generateMarkdown(allSections, `${APP_NAME} — ${profile.label}`);
  fs.writeFileSync(path.join(outputDir, 'user-guide.md'), markdown, 'utf-8');

  const html = generateHtml(markdown, `User Guide - ${profile.label}`);
  fs.writeFileSync(path.join(outputDir, 'user-guide.html'), html, 'utf-8');

  console.log(`Guide untuk ${profile.label} ditulis ke ${outputDir}`);
  if (skippedLog.length > 0) {
    console.log(`  ${skippedLog.length} halaman dilewati:`);
    for (const line of skippedLog) console.log(`    - ${line}`);
  }

  return { skippedCount: skippedLog.length };
}

function writeIndex(generatedProfiles: UserProfile[]): void {
  const rows = generatedProfiles
    .map(
      (p) =>
        `<li><a href="${p.key}/user-guide.html">${p.label}</a> <span class="muted">(${p.key}/user-guide.md)</span></li>`
    )
    .join('\n');

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>User Guide - ${APP_NAME}</title>
<style>
  body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f5f7fb; color: #1a2233; padding: 48px; }
  h1 { color: #0b2f6b; }
  ul { line-height: 2; font-size: 16px; }
  a { color: #1a4ba0; text-decoration: none; }
  a:hover { text-decoration: underline; }
  .muted { color: #5b6577; font-size: 13px; }
</style>
</head>
<body>
  <h1>User Guide - ${APP_NAME}</h1>
  <p>Pilih guide sesuai role:</p>
  <ul>
    ${rows}
  </ul>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUTPUT_ROOT, 'index.html'), html, 'utf-8');
}

async function main(): Promise<void> {
  const { route: singleRoute, user: userKey } = parseArgs();

  const profiles = userKey
    ? USER_PROFILES.filter((p) => p.key === userKey)
    : USER_PROFILES;

  if (userKey && profiles.length === 0) {
    console.error(
      `Tidak ada user dengan key "${userKey}". Pilihan: ${USER_PROFILES.map((p) => p.key).join(', ')}`
    );
    process.exit(1);
  }

  const pagesToCapture: PageConfig[] = singleRoute
    ? PAGE_MAP.filter((p) => p.route === singleRoute)
    : PAGE_MAP;

  if (singleRoute && pagesToCapture.length === 0) {
    console.error(`No page in PAGE_MAP matches route "${singleRoute}"`);
    process.exit(1);
  }

  fs.mkdirSync(OUTPUT_ROOT, { recursive: true });

  const browser = await chromium.launch({ slowMo: 500 });

  const generatedProfiles: UserProfile[] = [];
  for (const profile of profiles) {
    const result = await generateForProfile(browser, profile, pagesToCapture, singleRoute);
    if (result !== null) generatedProfiles.push(profile);
  }

  await browser.close();

  if (generatedProfiles.length === 0) {
    console.error(
      '\nTidak ada user yang berhasil di-generate — isi minimal satu kredensial role di .env.'
    );
    process.exit(1);
  }

  writeIndex(generatedProfiles);
  console.log(`\nIndex ditulis ke ${path.join(OUTPUT_ROOT, 'index.html')}`);
  console.log('\nDone.');
}

main().catch((err) => {
  console.error('Guide generation failed:', err);
  process.exit(1);
});
