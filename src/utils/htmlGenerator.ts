import { marked } from 'marked';

interface TocEntry {
  id: string;
  title: string;
  level: number;
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function buildTocAndAnchors(markdown: string): { markdown: string; toc: TocEntry[] } {
  const lines = markdown.split('\n');
  const toc: TocEntry[] = [];
  const seen = new Map<string, number>();

  const output = lines.map((line) => {
    const match = /^(##{1,2})\s+(.*)$/.exec(line);
    if (!match) return line;
    const level = match[1].length;
    const title = match[2].trim();
    let id = slugifyHeading(title);
    const count = seen.get(id) ?? 0;
    seen.set(id, count + 1);
    if (count > 0) id = `${id}-${count}`;
    toc.push({ id, title, level });
    return `${match[1]} <a id="${id}"></a>${title}`;
  });

  return { markdown: output.join('\n'), toc };
}

function renderTocHtml(toc: TocEntry[]): string {
  const items = toc
    .map(
      (entry) =>
        `<li class="toc-level-${entry.level}"><a href="#${entry.id}">${entry.title}</a></li>`
    )
    .join('\n');
  return `<ul class="toc-list">\n${items}\n</ul>`;
}

const STYLE = `
:root {
  --primary: #0b2f6b;
  --primary-light: #1a4ba0;
  --accent: #3b82f6;
  --bg: #f5f7fb;
  --surface: #ffffff;
  --text: #1a2233;
  --muted: #5b6577;
  --border: #e2e6ee;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  color: var(--text);
  background: var(--bg);
  display: flex;
  min-height: 100vh;
}

.sidebar {
  width: 280px;
  flex-shrink: 0;
  background: var(--primary);
  color: #ffffff;
  padding: 24px 20px;
  position: sticky;
  top: 0;
  height: 100vh;
  overflow-y: auto;
}

.sidebar h2 {
  font-size: 15px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #cfe0ff;
  margin: 0 0 16px;
}

.toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.toc-list li {
  margin: 2px 0;
}

.toc-list a {
  display: block;
  color: #e6edfb;
  text-decoration: none;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 13.5px;
  line-height: 1.4;
}

.toc-list a:hover {
  background: rgba(255, 255, 255, 0.12);
}

.toc-level-2 {
  padding-left: 12px;
}

.content {
  flex: 1;
  max-width: 880px;
  margin: 0 auto;
  padding: 48px 56px 96px;
}

h1 {
  color: var(--primary);
  font-size: 30px;
  margin-bottom: 4px;
}

h2 {
  color: var(--primary);
  border-bottom: 2px solid var(--border);
  padding-bottom: 8px;
  margin-top: 48px;
}

h3 {
  color: var(--primary-light);
  margin-top: 32px;
}

p { line-height: 1.65; color: var(--text); }

strong { color: var(--primary); }

code {
  background: #eef1f8;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 0.9em;
  color: var(--primary-light);
}

img {
  max-width: 100%;
  height: auto;
  border: 1px solid var(--border);
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(11, 47, 107, 0.08);
  margin: 16px 0;
}

ul, ol {
  line-height: 1.7;
}

hr {
  border: none;
  border-top: 1px solid var(--border);
  margin: 40px 0;
}

.meta {
  color: var(--muted);
  font-size: 14px;
  margin-bottom: 32px;
}

@media print {
  .sidebar { display: none; }
  .content { max-width: 100%; padding: 0; margin: 0; }
  body { display: block; }
  img { box-shadow: none; }
}

@media (max-width: 900px) {
  body { flex-direction: column; }
  .sidebar { position: relative; width: 100%; height: auto; }
  .content { padding: 24px; }
}
`;

export function generateHtml(markdown: string, appTitle: string): string {
  const { markdown: annotatedMarkdown, toc } = buildTocAndAnchors(markdown);
  const bodyHtml = marked.parse(annotatedMarkdown, { async: false }) as string;

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${appTitle}</title>
<style>${STYLE}</style>
</head>
<body>
  <nav class="sidebar">
    <h2>Daftar Isi</h2>
    ${renderTocHtml(toc)}
  </nav>
  <main class="content">
    ${bodyHtml}
  </main>
</body>
</html>
`;
}
