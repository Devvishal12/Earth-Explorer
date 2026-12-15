// Checks that the element ids each page's own scripts rely on exist on that page.
//
// Scripts shared by every page (earth.js, theme.js) deliberately use optional
// elements, so they are reported separately instead of counted as failures.
//
// Usage: node tools/audit-elements.mjs
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SHARED = new Set(['earth.js', 'theme.js']);

const htmlFiles = [];
const walk = dir => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'tools') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.html')) htmlFiles.push(full);
  }
};
walk(ROOT);

const ID_PATTERNS = [
  /getElementById\(\s*['"`]([\w-]+)['"`]\s*\)/g,
  /querySelector(?:All)?\(\s*['"`]#([\w-]+)['"`]\s*\)/g,
  /\$\(\s*['"`]#([\w-]+)['"`]\s*\)/g,
];

const idsIn = code => {
  const ids = new Set();
  for (const pattern of ID_PATTERNS) for (const match of code.matchAll(pattern)) ids.add(match[1]);
  return ids;
};

const importsOf = code => {
  const out = [];
  for (const match of code.matchAll(/from\s+['"](\.\/[^'"]+)['"]/g)) out.push(match[1]);
  for (const match of code.matchAll(/import\(\s*['"](\.\/[^'"]+)['"]\s*\)/g)) out.push(match[1]);
  return out;
};

const ownIds = path => (existsSync(path) ? idsIn(readFileSync(path, 'utf8')) : new Set());

function closureIds(path, seen = new Set()) {
  if (seen.has(path) || !existsSync(path)) return new Set();
  seen.add(path);
  const code = readFileSync(path, 'utf8');
  const ids = idsIn(code);
  for (const relative of importsOf(code)) {
    for (const id of closureIds(resolve(dirname(path), relative), seen)) ids.add(id);
  }
  return ids;
}

let strictIssues = 0;
let softNotes = 0;

for (const file of htmlFiles) {
  const rel = file.slice(ROOT.length + 1);
  const html = readFileSync(file, 'utf8');
  const pageIds = new Set([...html.matchAll(/\bid\s*=\s*"([^"]+)"/g)].map(match => match[1]));

  const scripts = [...html.matchAll(/<script[^>]*src\s*=\s*"([^"]+\.js)"/g)]
    .map(match => resolve(dirname(file), match[1].replace(/^\//, '')))
    .filter(path => existsSync(path));

  const strict = new Set();
  const closure = new Set();
  for (const script of scripts) {
    if (SHARED.has(script.split('/').pop())) continue;
    for (const id of ownIds(script)) strict.add(id);
    for (const id of closureIds(script)) closure.add(id);
  }

  const missingStrict = [...strict].filter(id => !pageIds.has(id));
  if (missingStrict.length) {
    console.log(`STRICT ${rel}: -> ${missingStrict.join(', ')}`);
    strictIssues++;
  }

  const missingSoft = [...closure].filter(id => !pageIds.has(id) && !missingStrict.includes(id));
  if (missingSoft.length) {
    console.log(`soft   ${rel}: -> ${missingSoft.join(', ')}`);
    softNotes++;
  }
}

console.log(`\n${htmlFiles.length} pages | strict failures: ${strictIssues} | soft (imported module) notes: ${softNotes}`);
