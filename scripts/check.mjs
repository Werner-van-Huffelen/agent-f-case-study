// Project rule checks from CLAUDE.md. Run with `npm run check` (after the type check).
// Each rule lists the lines it found; the script exits non-zero if any rule fails.
//
// Two ways a line can be allowed:
// - a `check-allow: <reason>` comment on the same line (the reason is required);
// - the baseline in scripts/check-baseline.json: counts per file for code imported from the
//   design system before the rules applied. A file may never go above its baseline, so new
//   code can't add to it; the baseline only ever shrinks (`node scripts/check.mjs --baseline`).
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const baselinePath = join(root, 'scripts/check-baseline.json');
const writeBaseline = process.argv.includes('--baseline');
const baseline = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : {};

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

const src = walk(join(root, 'src')).filter((f) => !f.includes('/Icons/svg/'));
const rel = (f) => relative(root, f);
const isTest = (f) => /\.test\.tsx?$/.test(f);
const COLOUR = /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d|hsla?\(\s*\d/g;

const rules = [
  {
    id: 'colour-css',
    name: 'No colour values in CSS outside src/styles/colors.css and theme.css (use the CSS variables)',
    files: src.filter((f) => f.endsWith('.css') && !/\/styles\/(colors|theme)\.css$/.test(f)),
    test: COLOUR,
  },
  {
    id: 'colour-tsx',
    name: 'No colour values in components and screens (use the CSS variables)',
    files: src.filter((f) => f.endsWith('.tsx') && !isTest(f)),
    test: COLOUR,
  },
  {
    id: 'names',
    name: 'No customer or company names in src/ (they belong in customers/<name>/profile.json)',
    files: src.filter((f) => /\.(ts|tsx|css)$/.test(f)),
    test: /nordlicht|werkzeug|wholesal|galvany|untitled ui/gi,
  },
  {
    id: 'float',
    name: 'No float maths on money in src/data, src/domain, src/screens and Amount (use integer cents)',
    files: src.filter((f) => /\/src\/(data|domain|screens|components\/Amount)\//.test(f) && /\.tsx?$/.test(f) && !isTest(f)),
    test: /parseFloat\(|toFixed\(|\bNumber\(|[*/]\s*100\b|Math\.round\(/g,
  },
  {
    id: 'inline-style',
    name: 'No inline styles (use classes and CSS variables)',
    files: src.filter((f) => f.endsWith('.tsx') && !isTest(f)),
    test: /style=\{/g,
  },
];

let failed = 0;
const newBaseline = {};
for (const rule of rules) {
  const hits = [];
  for (const file of rule.files) {
    const lines = readFileSync(file, 'utf8').split('\n');
    const fileHits = [];
    lines.forEach((line, i) => {
      if (/check-allow:\s*\S/.test(line)) return;
      rule.test.lastIndex = 0;
      if (rule.test.test(line)) fileHits.push(`  ${rel(file)}:${i + 1}`);
    });
    if (!fileHits.length) continue;
    const key = `${rule.id}:${rel(file)}`;
    const allowed = baseline[key] ?? 0;
    if (writeBaseline) newBaseline[key] = Math.min(fileHits.length, allowed || fileHits.length);
    if (fileHits.length > allowed) hits.push(...fileHits, `    (${fileHits.length} found, baseline allows ${allowed})`);
  }
  if (hits.length) {
    failed++;
    console.log(`✗ ${rule.name}`);
    console.log(hits.slice(0, 30).join('\n'));
    if (hits.length > 30) console.log(`  … and ${hits.length - 30} more`);
  } else {
    console.log(`✓ ${rule.name}`);
  }
}

// Not a failure, but worth seeing: colours a customer profile can't change yet.
const leftovers = src
  .filter((f) => f.endsWith('.css') && !f.endsWith('/styles/colors.css'))
  .reduce((n, f) => n + (readFileSync(f, 'utf8').match(/var\(--ds-c-/g) ?? []).length, 0);
console.log(`· ${leftovers} uses of unnamed colour variables (--ds-c-…); only named roles follow a profile.`);

if (writeBaseline) {
  writeFileSync(baselinePath, JSON.stringify(newBaseline, null, 2) + '\n');
  console.log(`Wrote ${rel(baselinePath)} (${Object.keys(newBaseline).length} entries).`);
  process.exit(0);
}
process.exit(failed ? 1 : 0);
