import path from 'path';
import fs from 'fs';
import { Page } from '@playwright/test';
import { PageConfig } from '../pages/pageMap';

export interface GuideSection {
  route: string;
  name: string;
  module: string;
  description: string;
  screenshotPath: string | null;
  buttons: string[];
  skipped: boolean;
  skipReason?: string;
}

const OUTPUT_DIR = path.join(process.cwd(), 'output');
const SCREENSHOTS_DIR = path.join(OUTPUT_DIR, 'screenshots');

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function screenshotFileName(pageConfig: PageConfig): string {
  return `${slugify(pageConfig.module)}-${slugify(pageConfig.name)}.png`;
}

async function isLikelyLoginRedirect(page: Page): Promise<boolean> {
  const url = page.url();
  return url.includes('/signin') || url.includes('/login');
}

async function extractTitle(page: Page, fallback: string): Promise<string> {
  const h1 = page.locator('h1').first();
  try {
    if (await h1.isVisible({ timeout: 3000 })) {
      const text = (await h1.textContent())?.trim();
      if (text) return text;
    }
  } catch {
    // ignore, fall back below
  }
  const title = (await page.title())?.trim();
  return title || fallback;
}

async function extractDescription(page: Page, fallback: string): Promise<string> {
  const candidates = page.locator(
    'p, [data-description], .description, .subtitle, header p'
  );
  try {
    const count = await candidates.count();
    for (let i = 0; i < Math.min(count, 10); i++) {
      const text = (await candidates.nth(i).textContent())?.trim();
      if (text && text.length > 15 && text.length < 300) {
        return text;
      }
    }
  } catch {
    // ignore, fall back below
  }
  return fallback;
}

async function extractButtons(page: Page): Promise<string[]> {
  const selector = 'button, [role="button"], a.btn, .fab';
  const locator = page.locator(selector);
  const labels = new Set<string>();
  try {
    const count = await locator.count();
    for (let i = 0; i < count; i++) {
      const el = locator.nth(i);
      const visible = await el.isVisible().catch(() => false);
      if (!visible) continue;
      const text = (await el.textContent().catch(() => ''))?.trim();
      const aria = await el.getAttribute('aria-label').catch(() => null);
      const label = text || aria || '';
      if (label && label.length < 60) {
        labels.add(label.replace(/\s+/g, ' '));
      }
    }
  } catch {
    // ignore extraction errors, return what we have
  }
  return Array.from(labels).slice(0, 25);
}

async function takeScreenshotWithRetry(
  page: Page,
  filePath: string,
  attempts = 3
): Promise<boolean> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await page.screenshot({ path: filePath, fullPage: true });
      return true;
    } catch (err) {
      if (attempt === attempts) {
        console.error(`  ! Screenshot failed after ${attempts} attempts: ${(err as Error).message}`);
        return false;
      }
      await page.waitForTimeout(1000);
    }
  }
  return false;
}

/**
 * Mirrors the anchor-id dedup logic in htmlGenerator.ts (which processes
 * every ## / ### heading in document order and appends -1, -2, ... to
 * repeated slugs) so links generated here land on the right anchor even
 * when two pages share the same name (e.g. "Komisi" in two modules).
 */
function buildToc(sections: GuideSection[]): string {
  const seen = new Map<string, number>();
  const nextId = (text: string): string => {
    const base = slugify(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count > 0 ? `${base}-${count}` : base;
  };

  const lines: string[] = [];
  let currentModule: string | null = null;
  for (const section of sections) {
    if (section.module !== currentModule) {
      currentModule = section.module;
      const id = nextId(section.module);
      lines.push(`- [${section.module}](#${id})`);
    }
    // Every section renders a ### heading in the document (even skipped
    // ones show a warning under it), so always consume an id here to stay
    // in sync with htmlGenerator's global per-heading dedup counter.
    const id = nextId(section.name);
    if (!section.skipped) {
      lines.push(`  - [${section.name}](#${id})`);
    }
  }
  return lines.join('\n');
}

export function generateMarkdown(sections: GuideSection[], appName: string): string {
  const generatedAt = new Date().toLocaleString('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  });

  const parts: string[] = [];
  parts.push(`# User Guide - ${appName}`);
  parts.push(`Generated: ${generatedAt}`);
  parts.push('');
  parts.push('## Daftar Isi');
  parts.push(buildToc(sections));
  parts.push('');
  parts.push('---');

  let currentModule: string | null = null;
  for (const section of sections) {
    if (section.module !== currentModule) {
      currentModule = section.module;
      parts.push('');
      parts.push(`## ${currentModule}`);
    }

    parts.push('');
    parts.push(`### ${section.name}`);
    parts.push(`**Route:** \`${section.route}\``);

    if (section.skipped) {
      parts.push('');
      parts.push(`> ⚠️ Halaman dilewati: ${section.skipReason ?? 'Tidak dapat diakses'}`);
      parts.push('');
      parts.push('---');
      continue;
    }

    parts.push(`**Deskripsi:** ${section.description}`);
    parts.push('');
    if (section.screenshotPath) {
      parts.push(`![Screenshot](${section.screenshotPath})`);
      parts.push('');
    }

    parts.push('**Tombol & Aksi Tersedia:**');
    if (section.buttons.length > 0) {
      for (const button of section.buttons) {
        parts.push(`- ${button}`);
      }
    } else {
      parts.push('- Tidak ada tombol aksi yang terdeteksi.');
    }

    parts.push('');
    parts.push('---');
  }

  return parts.join('\n');
}

export async function capturePageGuide(
  page: Page,
  pageConfig: PageConfig,
  screenshotsDir: string = SCREENSHOTS_DIR
): Promise<GuideSection> {
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  console.log(`-> Capturing ${pageConfig.module} / ${pageConfig.name} (${pageConfig.route})`);

  try {
    await page.goto(pageConfig.route, { waitUntil: 'domcontentloaded' });
  } catch (err) {
    return {
      route: pageConfig.route,
      name: pageConfig.name,
      module: pageConfig.module,
      description: pageConfig.description,
      screenshotPath: null,
      buttons: [],
      skipped: true,
      skipReason: `Navigation failed: ${(err as Error).message}`,
    };
  }

  await page.waitForLoadState('networkidle').catch(() => {});

  if (await isLikelyLoginRedirect(page)) {
    console.log(`  ! Skipped (redirected to login, likely no permission): ${pageConfig.route}`);
    return {
      route: pageConfig.route,
      name: pageConfig.name,
      module: pageConfig.module,
      description: pageConfig.description,
      screenshotPath: null,
      buttons: [],
      skipped: true,
      skipReason: 'Redirected to login page (no permission or session expired)',
    };
  }

  if (pageConfig.waitForSelector) {
    try {
      await page.waitForSelector(pageConfig.waitForSelector, { timeout: 10_000 });
    } catch {
      console.log(`  ! waitForSelector timed out for ${pageConfig.route}, continuing anyway`);
    }
  }

  await page.waitForTimeout(2000);

  const fileName = screenshotFileName(pageConfig);
  const filePath = path.join(screenshotsDir, fileName);
  const screenshotOk = await takeScreenshotWithRetry(page, filePath);

  const title = await extractTitle(page, pageConfig.name);
  const description = await extractDescription(page, pageConfig.description);
  const buttons = await extractButtons(page);

  return {
    route: pageConfig.route,
    name: title || pageConfig.name,
    module: pageConfig.module,
    description,
    screenshotPath: screenshotOk ? `screenshots/${fileName}` : null,
    buttons,
    skipped: false,
  };
}
