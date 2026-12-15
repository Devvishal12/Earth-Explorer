// Checks that every local link, anchor and asset reference in the site's HTML
// resolves to a file in the repository.
//
// Usage: node tools/audit-links.mjs
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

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

// Vercel rewrites (vercel.json) map clean URLs onto files in the repo.
const rewrites = new Map();
try {
  const config = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
  for (const rule of config.rewrites ?? []) rewrites.set(rule.source, rule.destination);
} catch {}

const resolveRewrite = path => {
  if (rewrites.has(path)) return rewrites.get(path);
  for (const [source, destination] of rewrites) {
    if (!source.includes(':')) continue;
    const pattern = new RegExp('^' + source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$');
    const match = path.match(pattern);
    if (match) return destination.replace(/:(\w+)/g, (_, key) => match[key]);
  }
  return null;
};

const ATTR = /(?:href|src)\s*=\s*"([^"]*)"/g;
const idsIn = html => new Set([...html.matchAll(/\bid\s*=\s*"([^"]+)"/g)].map(match => match[1]));

let broken = 0;
let checked = 0;

for (const file of htmlFiles) {
  const rel = file.slice(ROOT.length + 1);
  const html = readFileSync(file, 'utf8');
  const pageIds = idsIn(html);

  for (const match of html.matchAll(ATTR)) {
    const href = match[1];
    if (!href) continue;
    if (/^(https?:|mailto:|tel:|data:|javascript:)/.test(href)) continue;
    if (href.startsWith('#')) {
      const target = href.slice(1);
      if (target && !pageIds.has(target)) {
        console.log(`BROKEN ANCHOR ${rel} -> ${href}`);
        broken++;
      }
      continue;
    }
    const [pathPart, hash] = href.split('#');
    const clean = pathPart.split('?')[0];
    if (!clean) continue;
    const target = clean.startsWith('/')
      ? join(ROOT, clean)
      : resolve(dirname(file), clean);
    const rewritten = clean.startsWith('/') ? resolveRewrite(clean) : null;
    const resolved = rewritten ? join(ROOT, rewritten) : target;
    checked++;
    if (!existsSync(resolved)) {
      console.log(`BROKEN LINK ${rel} -> ${href}`);
      broken++;
    } else if (hash && resolved.endsWith('.html')) {
      const targetIds = idsIn(readFileSync(resolved, 'utf8'));
      if (!targetIds.has(hash)) {
        console.log(`BROKEN CROSS-ANCHOR ${rel} -> ${href}`);
        broken++;
      }
    }
  }
}

console.log(`\n${htmlFiles.length} html files, ${checked} local refs, ${broken} broken`);

// The shared chrome lives in a script, so its links are checked separately.
const chrome = join(ROOT, 'site-chrome.js');
if (existsSync(chrome)) {
  const code = readFileSync(chrome, 'utf8');
  for (const match of code.matchAll(/href\s*=\s*["']([^"']+)["']/g)) {
    const href = match[1];
    if (!href || /^(https?:|mailto:|tel:|data:|javascript:|#)/.test(href)) continue;
    const [pathPart, hash] = href.split('#');
    const clean = pathPart.split('?')[0];
    if (!clean) continue;
    const target = clean.startsWith('/') ? join(ROOT, clean) : resolve(ROOT, clean);
    checked++;
    if (!existsSync(target)) {
      console.log(`BROKEN LINK site-chrome.js -> ${href}`);
      broken++;
    } else if (hash && target.endsWith('.html')) {
      const targetIds = idsIn(readFileSync(target, 'utf8'));
      if (!targetIds.has(hash)) {
        console.log(`BROKEN CROSS-ANCHOR site-chrome.js -> ${href}`);
        broken++;
      }
    }
  }
  console.log(`site-chrome.js included, ${broken} broken in total`);
}
