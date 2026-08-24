import path from 'path';
import fs from 'fs';
import { chromium } from '@playwright/test';
import dotenv from 'dotenv';

import { Scenario } from '../src/scenarios/types';
import { runScenario } from '../src/scenarios/runner';
import { generateManualMarkdown, generateManualGuideHtml } from '../src/scenarios/manualGuide';

dotenv.config();

const APP_URL = process.env.APP_URL || 'http://localhost:5011';
const SCENARIOS_DIR = path.join(process.cwd(), 'scenarios');
const OUTPUT_ROOT = path.join(process.cwd(), 'output', 'scenarios');

function parseArgs(): { file?: string } {
  const args = process.argv.slice(2);
  const fileArg = args.find((a) => a.startsWith('--file='));
  return { file: fileArg ? fileArg.split('=').slice(1).join('=') : undefined };
}

function findScenarioFiles(): string[] {
  if (!fs.existsSync(SCENARIOS_DIR)) return [];
  return fs
    .readdirSync(SCENARIOS_DIR)
    .filter((f) => f.endsWith('.ts') && !f.startsWith('_'))
    .map((f) => path.join(SCENARIOS_DIR, f));
}

function loadScenario(filePath: string): Scenario {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require(filePath);
  const scenario: Scenario | undefined = mod.default ?? mod.scenario;
  if (!scenario || !scenario.key || !Array.isArray(scenario.steps)) {
    throw new Error(
      `${filePath} tidak meng-export Scenario yang valid (butuh "export default defineScenario({...})")`
    );
  }
  return scenario;
}

function writeScenarioIndex(): void {
  if (!fs.existsSync(OUTPUT_ROOT)) return;
  const scenarioDirs = fs
    .readdirSync(OUTPUT_ROOT)
    .filter((f) => fs.statSync(path.join(OUTPUT_ROOT, f)).isDirectory())
    .filter((f) => fs.existsSync(path.join(OUTPUT_ROOT, f, 'manual-guide.html')));

  if (scenarioDirs.length === 0) return;

  const rows = scenarioDirs
    .map((key) => `<li><a href="${key}/manual-guide.html">${key}</a></li>`)
    .join('\n');

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Daftar Skenario</title>
<style>
  body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f5f7fb; color: #1a2233; padding: 48px; }
  h1 { color: #0b2f6b; }
  ul { line-height: 2; font-size: 16px; }
  a { color: #1a4ba0; text-decoration: none; }
  a:hover { text-decoration: underline; }
</style>
</head>
<body>
  <h1>Daftar Skenario</h1>
  <ul>
    ${rows}
  </ul>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUTPUT_ROOT, 'index.html'), html, 'utf-8');
}

async function main(): Promise<void> {
  const { file } = parseArgs();

  const files = file ? [path.resolve(process.cwd(), file)] : findScenarioFiles();

  if (files.length === 0) {
    console.error(
      file
        ? `File skenario tidak ditemukan: ${file}`
        : `Tidak ada file skenario di ${SCENARIOS_DIR}. Buat file baru di sana (lihat scenarios/tambah-driver.ts).`
    );
    process.exit(1);
  }

  const browser = await chromium.launch({ slowMo: 500 });

  for (const filePath of files) {
    const scenario = loadScenario(filePath);
    console.log(`\n=== Skenario: ${scenario.title} (${scenario.key}) ===`);

    const outputDir = path.join(OUTPUT_ROOT, scenario.key);
    const screenshotsDir = path.join(outputDir, 'screenshots');
    fs.mkdirSync(outputDir, { recursive: true });

    const results = await runScenario(browser, scenario, APP_URL, outputDir);

    const markdown = generateManualMarkdown(scenario, results);
    fs.writeFileSync(path.join(outputDir, 'manual-guide.md'), markdown, 'utf-8');

    const html = generateManualGuideHtml(scenario, results, screenshotsDir);
    fs.writeFileSync(path.join(outputDir, 'manual-guide.html'), html, 'utf-8');

    const failed = results.filter((r) => r.error);
    console.log(`Guide skenario ditulis ke ${outputDir}`);
    if (failed.length > 0) {
      console.log(`  ${failed.length} langkah gagal/dilewati:`);
      for (const r of failed) console.log(`    - Langkah ${r.index} (${r.step.title}): ${r.error}`);
    }
  }

  await browser.close();

  writeScenarioIndex();
  console.log('\nDone.');
}

main().catch((err) => {
  console.error('Scenario run failed:', err);
  process.exit(1);
});
