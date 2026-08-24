import path from 'path';
import fs from 'fs';
import { Page } from '@playwright/test';
import { PageConfig } from '../pages/pageMap';

export interface FieldInfo {
  tag: 'input' | 'select' | 'textarea';
  type?: string;
  name?: string;
  id?: string;
  placeholder?: string;
  label?: string;
  selectorHint: string;
  note?: string;
}

interface RawFieldInfo {
  tag: 'input' | 'select' | 'textarea';
  type?: string;
  name?: string;
  id?: string;
  placeholder?: string;
  testId?: string;
  ariaLabel?: string;
  label?: string;
}

/** React's useId() output (e.g. ":r0:", ":r1a:") — resets per page load in
 * mount order, so it's usable as a rough positional hint but not a stable
 * identifier the way an author-assigned id is. */
const REACT_AUTO_ID = /^:r[0-9a-z]+:$/;

function computeFieldSelector(f: RawFieldInfo): { selectorHint: string; note?: string } {
  if (f.testId) return { selectorHint: `[data-testid="${f.testId}"]` };
  if (f.name) return { selectorHint: `[name="${f.name}"]` };
  if (f.placeholder) return { selectorHint: `[placeholder="${f.placeholder}"]` };
  if (f.id && !REACT_AUTO_ID.test(f.id)) return { selectorHint: `[id="${f.id}"]` };
  if (f.label) {
    return {
      selectorHint: `.MuiFormControl-root:has-text("${f.label.replace(/"/g, '\\"')}") ${f.tag}`,
      note: 'diambil dari teks label MUI di sekitarnya, bukan atribut langsung — cek manual kalau ada label duplikat di halaman ini',
    };
  }
  if (f.ariaLabel) return { selectorHint: `[aria-label="${f.ariaLabel}"]` };
  if (f.id) {
    return {
      selectorHint: `[id="${f.id}"]`,
      note: 'id auto-generated React (useId), bisa berubah kalau struktur komponen di halaman berubah',
    };
  }
  return { selectorHint: '' };
}

export interface ButtonInfo {
  label: string;
  selectorHint: string;
  occurrences: number;
}

export interface PageInventory {
  route: string;
  module: string;
  name: string;
  screenshotPath: string | null;
  skipped: boolean;
  skipReason?: string;
  fields: FieldInfo[];
  buttons: ButtonInfo[];
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

async function isLikelyLoginRedirect(page: Page): Promise<boolean> {
  const url = page.url();
  return url.includes('/signin') || url.includes('/login');
}

async function extractFields(page: Page): Promise<FieldInfo[]> {
  const raw: RawFieldInfo[] = await page.evaluate(() => {
    function labelFor(el: HTMLElement): string {
      const id = el.getAttribute('id');
      if (id) {
        try {
          const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
          if (lbl?.textContent) return lbl.textContent.trim();
        } catch {
          // invalid selector (shouldn't happen with CSS.escape), fall through
        }
      }
      const parentLabel = el.closest('label');
      if (parentLabel?.textContent) return parentLabel.textContent.trim();
      // Material-UI (and similar libs) render the label as a sibling inside
      // a shared wrapper rather than wiring it via for/id — walk up to that
      // wrapper and look for a <label> inside it.
      const wrapper = el.closest(
        '.MuiFormControl-root, [class*="FormControl"], [class*="form-group"], [class*="field"]'
      );
      const wrapperLabel = wrapper?.querySelector('label');
      if (wrapperLabel?.textContent) return wrapperLabel.textContent.trim();
      return '';
    }

    const elements = Array.from(document.querySelectorAll('input, select, textarea'));
    return elements
      .map((el) => {
        const tag = el.tagName.toLowerCase() as 'input' | 'select' | 'textarea';
        const type = tag === 'input' ? (el as HTMLInputElement).type : undefined;
        const style = window.getComputedStyle(el as HTMLElement);
        const visible =
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          (el as HTMLElement).offsetParent !== null;
        if (!visible || type === 'hidden' || type === 'submit' || type === 'button') return null;
        return {
          tag,
          type,
          name: el.getAttribute('name') || undefined,
          id: el.getAttribute('id') || undefined,
          placeholder: el.getAttribute('placeholder') || undefined,
          testId: el.getAttribute('data-testid') || undefined,
          ariaLabel: el.getAttribute('aria-label') || undefined,
          label: labelFor(el as HTMLElement) || undefined,
        };
      })
      .filter((f): f is NonNullable<typeof f> => f !== null);
  });

  const seen = new Set<string>();
  const fields: FieldInfo[] = [];
  for (const f of raw) {
    const key = JSON.stringify([f.tag, f.type, f.name, f.id, f.placeholder, f.label]);
    if (seen.has(key)) continue;
    seen.add(key);
    const { selectorHint, note } = computeFieldSelector(f);
    fields.push({
      tag: f.tag,
      type: f.type,
      name: f.name,
      id: f.id,
      placeholder: f.placeholder,
      label: f.label,
      selectorHint,
      note,
    });
  }
  return fields;
}

async function extractButtons(page: Page): Promise<ButtonInfo[]> {
  const raw = await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll('button, [role="button"], a.btn, .fab'));
    return nodes
      .map((el) => {
        const style = window.getComputedStyle(el as HTMLElement);
        const visible =
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          (el as HTMLElement).offsetParent !== null;
        if (!visible) return null;

        const text = (el.textContent || '').trim().replace(/\s+/g, ' ');
        const ariaLabel = el.getAttribute('aria-label') || '';
        const label = text || ariaLabel;
        if (!label || label.length > 60) return null;

        const testId = el.getAttribute('data-testid');
        const id = el.getAttribute('id');
        let selectorHint = '';
        if (testId) selectorHint = `[data-testid="${testId}"]`;
        else if (id) selectorHint = `[id="${id}"]`;
        else selectorHint = `button:has-text("${label.replace(/"/g, '\\"')}")`;

        return { label, selectorHint };
      })
      .filter((b): b is { label: string; selectorHint: string } => b !== null);
  });

  const byLabel = new Map<string, ButtonInfo>();
  for (const b of raw) {
    const existing = byLabel.get(b.label);
    if (existing) {
      existing.occurrences++;
    } else {
      byLabel.set(b.label, { label: b.label, selectorHint: b.selectorHint, occurrences: 1 });
    }
  }
  return Array.from(byLabel.values());
}

export async function inspectPage(
  page: Page,
  pageConfig: PageConfig,
  screenshotsDir: string
): Promise<PageInventory> {
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  console.log(`-> Inspecting ${pageConfig.module} / ${pageConfig.name} (${pageConfig.route})`);

  try {
    await page.goto(pageConfig.route, { waitUntil: 'domcontentloaded' });
  } catch (err) {
    return {
      route: pageConfig.route,
      module: pageConfig.module,
      name: pageConfig.name,
      screenshotPath: null,
      skipped: true,
      skipReason: `Navigation failed: ${(err as Error).message}`,
      fields: [],
      buttons: [],
    };
  }

  await page.waitForLoadState('networkidle').catch(() => {});

  if (await isLikelyLoginRedirect(page)) {
    console.log(`  ! Skipped (redirected to login): ${pageConfig.route}`);
    return {
      route: pageConfig.route,
      module: pageConfig.module,
      name: pageConfig.name,
      screenshotPath: null,
      skipped: true,
      skipReason: 'Redirected to login page (no permission or session expired)',
      fields: [],
      buttons: [],
    };
  }

  if (pageConfig.waitForSelector) {
    await page.waitForSelector(pageConfig.waitForSelector, { timeout: 10_000 }).catch(() => {
      console.log(`  ! waitForSelector timed out for ${pageConfig.route}, continuing anyway`);
    });
  }

  await page.waitForTimeout(1500);

  const fileName = `${slugify(pageConfig.module)}-${slugify(pageConfig.name)}.png`;
  const filePath = path.join(screenshotsDir, fileName);
  let screenshotPath: string | null = null;
  try {
    await page.screenshot({ path: filePath, fullPage: true });
    screenshotPath = `screenshots/${fileName}`;
  } catch (err) {
    console.log(`  ! Screenshot failed: ${(err as Error).message}`);
  }

  const fields = await extractFields(page);
  const buttons = await extractButtons(page);

  return {
    route: pageConfig.route,
    module: pageConfig.module,
    name: pageConfig.name,
    screenshotPath,
    skipped: false,
    fields,
    buttons,
  };
}
