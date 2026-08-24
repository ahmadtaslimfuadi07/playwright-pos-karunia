import fs from 'fs';
import path from 'path';
import { marked } from 'marked';

import { USER_PROFILES } from '../auth/users';
import { Scenario } from './types';
import { StepResult } from './runner';

function badgeFor(userKey: string): string {
  return USER_PROFILES.find((p) => p.key === userKey)?.badge ?? userKey;
}

/**
 * Renders a scenario as prose — matching the hand-written reference guides
 * in contoh/ (numbered "Langkah N — Judul <role badge>" sections, narrative
 * paragraphs, one screenshot + italic caption per step) rather than the
 * bullet/action-log dump a naive automation report would produce.
 */
export function generateManualMarkdown(scenario: Scenario, results: StepResult[]): string {
  const parts: string[] = [];
  parts.push(`# Manual Guide — ${scenario.title}`);
  parts.push('');
  parts.push(`<div class="meta">\n${scenario.description}\n</div>`);
  parts.push('');
  parts.push('---');

  for (const result of results) {
    const { step } = result;
    parts.push('');
    parts.push(`## Langkah ${result.index} — ${step.title} <span class="role">${badgeFor(step.user)}</span>`);

    if (result.error) {
      parts.push('');
      parts.push(`<div class="warning">⚠️ Langkah ini gagal dijalankan: ${result.error}</div>`);
      parts.push('');
      parts.push('---');
      continue;
    }

    if (step.description) {
      for (const paragraph of step.description.split(/\n\n+/)) {
        parts.push('');
        parts.push(`<p>${paragraph.trim()}</p>`);
      }
    }

    if (result.screenshotPath) {
      parts.push('');
      parts.push(`![Screenshot](${result.screenshotPath})`);
    }
    if (step.caption) {
      parts.push(`<div class="caption">${step.caption}</div>`);
    }

    parts.push('');
    parts.push('---');
  }

  parts.push('');
  parts.push(`<footer>Manual Guide — ${scenario.title} — Esteh Karunia Point of Sale</footer>`);

  return parts.join('\n');
}

/** Inlines every `screenshots/xxx.png` reference as a base64 data URI so the
 * HTML build is a single self-contained file, while the .md source on disk
 * keeps the lightweight relative path (readable, git-diff friendly). */
export function embedScreenshotsAsBase64(markdown: string, screenshotsDir: string): string {
  return markdown.replace(/!\[([^\]]*)\]\((screenshots\/[^)]+)\)/g, (match, alt, relPath) => {
    const filePath = path.join(screenshotsDir, path.basename(relPath));
    if (!fs.existsSync(filePath)) return match;
    const base64 = fs.readFileSync(filePath).toString('base64');
    return `![${alt}](data:image/png;base64,${base64})`;
  });
}

const MANUAL_GUIDE_STYLE = `
  body { font-family: Arial, Helvetica, sans-serif; max-width: 900px; margin: 40px auto; padding: 0 20px; color: #222; line-height: 1.6; background: #fff; }
  h1 { color: #1e7a4a; border-bottom: 3px solid #1e7a4a; padding-bottom: 10px; }
  h2 { color: #1e7a4a; margin-top: 40px; border-left: 5px solid #1e7a4a; padding-left: 10px; }
  .meta { background:#f3f7f5; padding:12px 16px; border-radius:8px; font-size:14px; color:#444; }
  .caption { font-size: 13px; color: #666; font-style: italic; margin-top: -4px; margin-bottom: 16px; }
  .role { display:inline-block; background:#1e7a4a; color:#fff; font-size:12px; padding:2px 8px; border-radius:10px; margin-left:8px; vertical-align:middle; }
  .warning { background:#fdf1ec; border-left:4px solid #c0522f; padding:10px 14px; border-radius:4px; color:#7a3319; }
  hr { border: none; border-top: 1px solid #ddd; margin: 40px 0; }
  footer { font-size:12px; color:#888; margin-top: 60px; text-align:center; }
  img { max-width:100%; border:1px solid #ccc; border-radius:6px; margin:10px 0; box-shadow:0 1px 4px rgba(0,0,0,0.15); }
  p { margin: 10px 0; }
`;

export function generateManualGuideHtml(
  scenario: Scenario,
  results: StepResult[],
  screenshotsDir: string
): string {
  const markdown = generateManualMarkdown(scenario, results);
  const withInlineImages = embedScreenshotsAsBase64(markdown, screenshotsDir);
  const body = marked.parse(withInlineImages, { async: false }) as string;

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Manual Guide - ${scenario.title} - Esteh Karunia POS</title>
<style>${MANUAL_GUIDE_STYLE}</style>
</head>
<body>
${body}
</body>
</html>
`;
}
