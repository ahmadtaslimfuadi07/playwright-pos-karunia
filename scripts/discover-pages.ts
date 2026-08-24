import path from 'path';
import fs from 'fs';
import { chromium } from '@playwright/test';
import dotenv from 'dotenv';

import { loginToApp, authStatePathFor } from '../src/auth/login';
import { USER_PROFILES, credentialsFor, hasCredentials } from '../src/auth/users';
import { PAGE_MAP, PageConfig } from '../src/pages/pageMap';
import { inspectPage, PageInventory } from '../src/discovery/inspectPage';
import { generateInventoryMarkdown } from '../src/discovery/inventoryReport';
import { generateHtml } from '../src/utils/htmlGenerator';

dotenv.config();

const APP_URL = process.env.APP_URL || 'http://localhost:5011';
const OUTPUT_ROOT = path.join(process.cwd(), 'output', 'discovery');

function parseArgs(): { route?: string; user: string } {
  const args = process.argv.slice(2);
  const routeArg = args.find((a) => a.startsWith('--route='));
  const userArg = args.find((a) => a.startsWith('--user='));
  return {
    route: routeArg ? routeArg.split('=').slice(1).join('=') : undefined,
    user: userArg ? userArg.split('=').slice(1).join('=') : 'super-admin',
  };
}

async function main(): Promise<void> {
  const { route: singleRoute, user: userKey } = parseArgs();

  const profile = USER_PROFILES.find((p) => p.key === userKey);
  if (!profile) {
    console.error(
      `Tidak ada user dengan key "${userKey}". Pilihan: ${USER_PROFILES.map((p) => p.key).join(', ')}`
    );
    process.exit(1);
  }
  if (!hasCredentials(profile)) {
    console.error(`Kredensial ${profile.emailEnv}/${profile.passwordEnv} belum diisi di .env`);
    process.exit(1);
  }

  const pagesToCapture: PageConfig[] = singleRoute
    ? PAGE_MAP.filter((p) => p.route === singleRoute)
    : PAGE_MAP;

  if (singleRoute && pagesToCapture.length === 0) {
    console.error(`No page in PAGE_MAP matches route "${singleRoute}"`);
    process.exit(1);
  }

  const outputDir = path.join(OUTPUT_ROOT, profile.key);
  const screenshotsDir = path.join(outputDir, 'screenshots');
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const browser = await chromium.launch({ slowMo: 500 });

  console.log(`Logging in as ${profile.label} ...`);
  const authStatePath = authStatePathFor(profile.key);
  const loginContext = await browser.newContext({ baseURL: APP_URL });
  const loginPage = await loginContext.newPage();
  await loginToApp(loginPage, credentialsFor(profile), authStatePath);
  await loginContext.close();
  console.log('Login successful.\n');

  const context = await browser.newContext({
    baseURL: APP_URL,
    viewport: { width: 1440, height: 900 },
    storageState: authStatePath,
  });
  const page = await context.newPage();

  const inventories: PageInventory[] = [];
  for (const pageConfig of pagesToCapture) {
    const inv = await inspectPage(page, pageConfig, screenshotsDir);
    inventories.push(inv);
  }

  await context.close();
  await browser.close();

  const markdown = generateInventoryMarkdown(inventories, profile.label);
  fs.writeFileSync(path.join(outputDir, 'page-inventory.md'), markdown, 'utf-8');

  const html = generateHtml(markdown, `Page Inventory - ${profile.label}`);
  fs.writeFileSync(path.join(outputDir, 'page-inventory.html'), html, 'utf-8');

  fs.writeFileSync(
    path.join(outputDir, 'page-inventory.json'),
    JSON.stringify(inventories, null, 2),
    'utf-8'
  );

  const skipped = inventories.filter((i) => i.skipped);
  const withNoElements = inventories.filter((i) => !i.skipped && i.fields.length === 0 && i.buttons.length === 0);

  console.log(`\nInventory ditulis ke ${outputDir}`);
  console.log(`  - page-inventory.md / .html (baca ini untuk lihat selector)`);
  console.log(`  - page-inventory.json (buat copy-paste programatik)`);
  if (skipped.length > 0) {
    console.log(`\n${skipped.length} halaman dilewati:`);
    for (const s of skipped) console.log(`  - ${s.module} / ${s.name} (${s.route}): ${s.skipReason}`);
  }
  if (withNoElements.length > 0) {
    console.log(`\n${withNoElements.length} halaman terbuka tapi tidak ada button/field terdeteksi (mungkin render-nya lambat, atau elemen di dalam iframe/shadow DOM):`);
    for (const p of withNoElements) console.log(`  - ${p.module} / ${p.name} (${p.route})`);
  }

  console.log('\nDone.');
}

main().catch((err) => {
  console.error('Discovery run failed:', err);
  process.exit(1);
});
