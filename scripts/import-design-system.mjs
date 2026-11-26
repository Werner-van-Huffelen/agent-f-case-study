// Imports the design system into this repository and makes it neutral and themeable.
// Usage: node scripts/import-design-system.mjs "<path to design system>"
//
// What it does, all deterministically (no agent involved):
// 1. Copies src/components (without Logo and FileUpload) and src/styles/design-tokens.ts.
// 2. Renames the class prefix to `ds-` and removes the original brand and kit names.
// 3. Replaces every colour literal in component CSS with a CSS variable, and writes
//    all variables to src/styles/colors.css, so a customer profile can override them.
// 4. Swaps the font for the open Inter font.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const source = process.argv[2];
if (!source) {
  console.error('Usage: node scripts/import-design-system.mjs "<path to design system>"');
  process.exit(1);
}
const root = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['Logo', 'FileUpload']);

// 1. Copy
const dest = join(root, 'src/components');
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
for (const name of readdirSync(join(source, 'src/components'))) {
  if (SKIP.has(name)) continue;
  cpSync(join(source, 'src/components', name), join(dest, name), { recursive: true });
}
mkdirSync(join(root, 'src/styles'), { recursive: true });
cpSync(join(source, 'src/styles/design-tokens.ts'), join(root, 'src/styles/design-tokens.ts'));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}
const files = [...walk(dest), join(root, 'src/styles/design-tokens.ts')].filter(
  (f) => /\.(ts|tsx|css)$/.test(f) && !f.includes('/svg/'),
);

// 2. Neutralise names
const nameRules = [
  [/\(purple from Untitled UI base, remapped via GALVANY theme\)/g, ''],
  [/Untitled UI/g, 'the base palette'],
  [/@galvany\/design-system/g, '../components'],
  [/GALVANY Design System — extracted from Figma/g, 'Design system'],
  [/GALVANY Design System —\s*/g, 'Design system: '],
  [/\(GALVANY design system\)/g, ''],
  [/the GALVANY design system/g, 'the design system'],
  [/GALVANY/g, ''],
  [/galvany-/g, 'ds-'],
  [/Galvany|galvany/g, 'ds'],
];

// 3. Colours
const KNOWN = {
  '200,168,78,1': '--ds-brand',
  '212,184,94,1': '--ds-brand-light',
  '184,150,46,1': '--ds-brand-dark',
  '6,5,0,1': '--ds-primary',
  '49,48,43,1': '--ds-primary-hover',
  '255,255,255,1': '--ds-white',
  '0,0,0,1': '--ds-black',
  '234,233,232,1': '--ds-neutral-100',
  '216,216,216,1': '--ds-neutral-200',
  '168,167,165,1': '--ds-neutral-300',
  '238,238,236,1': '--ds-neutral-50',
  '23,19,3,1': '--ds-neutral-950',
  '22,163,74,1': '--ds-success',
  '202,138,4,1': '--ds-warning',
  '220,38,38,1': '--ds-error',
  '37,99,235,1': '--ds-info',
};
const COLOUR = /#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b|rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)/g;
const vars = new Map(); // key -> { name, literal }

function keyOf(m) {
  let r, g, b, a = 1;
  if (m[1]) {
    let h = m[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    if (h.length === 8) a = Math.round((parseInt(h.slice(6, 8), 16) / 255) * 1000) / 1000;
  } else {
    r = +m[2]; g = +m[3]; b = +m[4];
    if (m[5] !== undefined) a = m[5].endsWith('%') ? parseFloat(m[5]) / 100 : +m[5];
  }
  return { key: `${r},${g},${b},${a}`, r, g, b, a };
}
function varFor(m) {
  const { key, r, g, b, a } = keyOf(m);
  if (!vars.has(key)) {
    const hex = [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('');
    const name = KNOWN[key] ?? `--ds-c-${hex}${a === 1 ? '' : `-a${String(Math.round(a * 1000)).padStart(3, '0')}`}`;
    const literal = a === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`;
    vars.set(key, { name, literal });
  }
  return `var(${vars.get(key).name})`;
}

let replaced = 0;
for (const file of files) {
  let text = readFileSync(file, 'utf8');
  for (const [from, to] of nameRules) text = text.replace(from, to);
  if (file.endsWith('.css')) {
    text = text.replace(COLOUR, (...m) => { replaced++; return varFor(m); });
    text = text.replace(/'TT Interphases Pro'[^;]*;/g, 'var(--ds-font-sans);');
  }
  if (file.endsWith('design-tokens.ts')) {
    text = text.replace(/'TT Interphases Pro'/g, "'Inter Variable'");
  }
  if (file.endsWith('components/index.ts')) {
    text = text.replace(/export (type )?\{[^}]*\} from '\.\/(Logo|FileUpload)';\n/g, '');
  }
  writeFileSync(file, text);
}
// Known variables are always defined, so a profile can override them even if unused.
for (const [key, name] of Object.entries(KNOWN)) {
  if (![...vars.values()].some((v) => v.name === name)) {
    const [r, g, b] = key.split(',');
    vars.set(key, { name, literal: `rgb(${r}, ${g}, ${b})` });
  }
}

const known = [...vars.values()].filter((v) => !v.name.startsWith('--ds-c-'));
const other = [...vars.values()].filter((v) => v.name.startsWith('--ds-c-')).sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(join(root, 'src/styles/colors.css'), `/* Generated by scripts/import-design-system.mjs. Every colour the components use.
   A customer profile overrides these (at least --ds-brand, --ds-brand-light, --ds-brand-dark). */
:root {
  --ds-font-sans: 'Inter Variable', system-ui, -apple-system, 'Segoe UI', sans-serif;

  /* Named roles */
${known.map((v) => `  ${v.name}: ${v.literal};`).join('\n')}

  /* Other colours from the component styles */
${other.map((v) => `  ${v.name}: ${v.literal};`).join('\n')}
}
`);

const kept = readdirSync(dest).filter((n) => statSync(join(dest, n)).isDirectory());
const cssImports = kept
  .flatMap((n) => readdirSync(join(dest, n)).filter((f) => f.endsWith('.css')).map((f) => `@import '../components/${n}/${f}';`))
  .join('\n');
writeFileSync(join(root, 'src/styles/global.css'), `/* Global styles: colour variables first, then the component styles. */
@import './colors.css';
@import './theme.css';
${cssImports}

*,
*::before,
*::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: var(--ds-font-sans);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  color: var(--ds-neutral-950);
  overflow-y: scroll;
}
`);

console.log(`Copied ${kept.length} component folders (${[...SKIP].join(', ')} left out).`);
console.log(`Replaced ${replaced} colour values with ${vars.size} CSS variables (${known.length} named roles).`);
console.log(`Wrote ${relative(root, join(root, 'src/styles/colors.css'))} and src/styles/global.css.`);
