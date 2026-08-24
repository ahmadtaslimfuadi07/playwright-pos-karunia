import { PageInventory } from './inspectPage';

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function generateInventoryMarkdown(inventories: PageInventory[], profileLabel: string): string {
  const generatedAt = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });

  const parts: string[] = [];
  parts.push(`# Page Inventory - ${profileLabel}`);
  parts.push(`Generated: ${generatedAt}`);
  parts.push('');
  parts.push(
    'Daftar tombol dan field input yang terdeteksi di tiap halaman, beserta ' +
      '"selector hint" yang bisa langsung dipakai di `scenarios/*.ts` (field ' +
      '`selector` pada `ScenarioAction`). Selector di sini hasil deteksi ' +
      'otomatis — cek lagi manual sebelum dipakai kalau ragu.'
  );
  parts.push('');
  parts.push('## Daftar Halaman');
  parts.push(buildToc(inventories));
  parts.push('');
  parts.push('---');

  let currentModule: string | null = null;
  for (const inv of inventories) {
    if (inv.module !== currentModule) {
      currentModule = inv.module;
      parts.push('');
      parts.push(`## ${inv.module}`);
    }

    parts.push('');
    parts.push(`### ${inv.name}`);
    parts.push(`**Route:** \`${inv.route}\``);

    if (inv.skipped) {
      parts.push('');
      parts.push(`> ⚠️ Halaman dilewati: ${inv.skipReason ?? 'Tidak dapat diakses'}`);
      parts.push('');
      parts.push('---');
      continue;
    }

    if (inv.screenshotPath) {
      parts.push('');
      parts.push(`![Screenshot](${inv.screenshotPath})`);
    }

    parts.push('');
    parts.push('**Input/Form Fields:**');
    if (inv.fields.length > 0) {
      parts.push('');
      parts.push('| Label | Tag | Type | Selector Hint | Catatan |');
      parts.push('|---|---|---|---|---|');
      for (const f of inv.fields) {
        parts.push(
          `| ${escapeCell(f.label || '-')} | ${f.tag} | ${f.type ?? '-'} | \`${escapeCell(f.selectorHint || '(tidak ada atribut unik, cek manual)')}\` | ${escapeCell(f.note ?? '')} |`
        );
      }
    } else {
      parts.push('- Tidak ada field terdeteksi di halaman ini.');
    }

    parts.push('');
    parts.push('**Buttons:**');
    if (inv.buttons.length > 0) {
      parts.push('');
      parts.push('| Label | Selector Hint | Catatan |');
      parts.push('|---|---|---|');
      for (const b of inv.buttons) {
        const note = b.occurrences > 1 ? `muncul ${b.occurrences}x (kemungkinan per baris tabel)` : '';
        parts.push(`| ${escapeCell(b.label)} | \`${escapeCell(b.selectorHint)}\` | ${note} |`);
      }
    } else {
      parts.push('- Tidak ada tombol terdeteksi di halaman ini.');
    }

    parts.push('');
    parts.push('---');
  }

  return parts.join('\n');
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Mirrors the anchor-id dedup logic in htmlGenerator.ts (processes every
 * ## / ### heading in document order, appending -1, -2, ... to repeated
 * slugs) so these TOC links land on the right anchor even when two pages
 * share a name across modules (e.g. "Stok" appears more than once).
 */
function buildToc(inventories: PageInventory[]): string {
  const seen = new Map<string, number>();
  const nextId = (text: string): string => {
    const base = slugify(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count > 0 ? `${base}-${count}` : base;
  };

  const lines: string[] = [];
  let currentModule: string | null = null;
  for (const inv of inventories) {
    if (inv.module !== currentModule) {
      currentModule = inv.module;
      const id = nextId(inv.module);
      lines.push(`- [${inv.module}](#${id})`);
    }
    const id = nextId(inv.name);
    lines.push(`  - [${inv.name}](#${id})`);
  }
  return lines.join('\n');
}
