#!/usr/bin/env node
// Exports Claude Code session transcripts (.jsonl) as readable, scrubbed Markdown.
// See docs/agents/framework.md, "Transcripts".
//
//   node scripts/export-transcripts.mjs <session.jsonl> <outDir> [--flag word,word] [--engine-output dir]
//
// One Markdown file per session, plus one per subagent transcript stored next to it
// (<session>/subagents/agent-*.jsonl). Pass a subagent file directly to export just that agent.
//
// Scrubbing happens before anything is written: IBANs, every e-mail address, VAT ids,
// partner names and contact persons read from engine-output at runtime, and home paths.
// --flag words (never stored in the repo) mark paragraphs with "> [REVIEW]" for the manual read.
// Nothing here prints transcript content, engine-output values or flag words to the console.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAX_LINE = 160;
const RESULT_LINES = 3;
const MIN_NAME_LENGTH = 4;

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- scrubbing ----------

/** Reads partners from engine-output at runtime. Returns replacement rules; values are never logged. */
export function loadPartnerRules(engineOutputDir) {
  const file = join(engineOutputDir, 'partners.json');
  if (!existsSync(file)) throw new Error(`engine-output/partners.json not found in ${engineOutputDir}`);
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new Error('engine-output/partners.json is not valid JSON');
  }
  const partners = Array.isArray(data) ? data : Object.values(data).find(Array.isArray) ?? [];
  const rules = [];
  for (const p of partners) {
    const id = String(p.id ?? '').trim();
    const placeholder = `[PARTNER ${id || '?'}]`;
    for (const key of ['name', 'contact_person']) {
      const v = typeof p[key] === 'string' ? p[key].trim() : '';
      if (v.length >= MIN_NAME_LENGTH) rules.push({ value: v, placeholder });
    }
    for (const [key, placeholder2] of [['vat_id', '[VAT-ID]'], ['iban', '[IBAN]'], ['email', '[E-MAIL]']]) {
      const v = typeof p[key] === 'string' ? p[key].trim() : '';
      if (v.length >= MIN_NAME_LENGTH) rules.push({ value: v, placeholder: placeholder2 });
    }
  }
  // Longest first so "Acme GmbH & Co. KG" wins over "Acme GmbH".
  rules.sort((a, b) => b.value.length - a.value.length);
  return rules;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
// Country code + check digits + 2..7 groups of 4 + optional short tail; spaces optional.
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g;

/** Builds scrub(text). `home` is the home directory to shorten to `~`. */
export function makeScrubber({ partnerRules = [], home = homedir() } = {}) {
  const homeRules = [];
  if (home) {
    homeRules.push([new RegExp(escapeRegExp(home.replace(/\/$/, '')) + '(?=$|[^A-Za-z0-9._-])', 'g'), '~']);
    const user = basename(home);
    // Claude Code's encoded project folder names: -Users-<user>-Documents-...
    if (user) homeRules.push([new RegExp('-Users-' + escapeRegExp(user).replace(/\\\./g, '[.-]'), 'g'), '-~']);
  }
  homeRules.push([/\/(?:Users|home)\/[^/\s"'`)\]]+/g, '~']);
  const partnerRes = partnerRules.map((r) => ({
    re: new RegExp(escapeRegExp(r.value), 'gi'),
    placeholder: r.placeholder,
  }));
  return function scrub(text) {
    let out = String(text);
    out = out.replace(EMAIL, '[E-MAIL]').replace(IBAN, '[IBAN]');
    for (const { re, placeholder } of partnerRes) out = out.replace(re, placeholder);
    for (const [re, rep] of homeRules) out = out.replace(re, rep);
    return out;
  };
}

// ---------- flagging ----------

/** Splits Markdown into paragraphs, keeping fenced code blocks whole. */
function paragraphs(md) {
  const out = [];
  let cur = [];
  let fence = false;
  for (const line of md.split('\n')) {
    if (/^\s*```/.test(line)) fence = !fence;
    if (!fence && line.trim() === '' && !/^\s*```/.test(line)) {
      if (cur.length) out.push(cur.join('\n'));
      cur = [];
    } else cur.push(line);
  }
  if (cur.length) out.push(cur.join('\n'));
  return out;
}

/** Scrubs each paragraph, and marks those that contain a flag word (matched on the unscrubbed text). */
export function scrubAndFlag(md, scrub, flags = []) {
  const needles = flags.map((f) => f.trim().toLowerCase()).filter(Boolean);
  return (
    paragraphs(md)
      .map((p) => {
        const hit = needles.length > 0 && needles.some((n) => p.toLowerCase().includes(n));
        return (hit ? '> [REVIEW]\n' : '') + scrub(p);
      })
      .join('\n\n') + '\n'
  );
}

// ---------- rendering ----------

const clip = (s, n = MAX_LINE) => {
  const one = String(s).replace(/\s+/g, ' ').trim();
  return one.length > n ? one.slice(0, n - 1) + '…' : one;
};

function blocksOf(content) {
  if (typeof content === 'string') return [{ type: 'text', text: content }];
  return Array.isArray(content) ? content : [];
}

const stripReminders = (text) =>
  text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '[system reminder omitted]').trim();

/** One-line description of a tool call. */
export function describeToolCall(name, input = {}) {
  const i = input ?? {};
  const detail =
    i.description ||
    i.file_path ||
    i.notebook_path ||
    i.path ||
    (i.pattern && `${i.pattern}${i.path ? ` in ${i.path}` : ''}`) ||
    i.command ||
    i.url ||
    i.query ||
    i.skill ||
    i.prompt ||
    (i.subject && String(i.subject)) ||
    '';
  const extra = name === 'Agent' && i.subagent_type ? `${i.subagent_type}: ` : '';
  return `- **${name}** ${extra}${clip(detail, 140)}`.trimEnd();
}

function resultText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content))
    return content.map((b) => (b.type === 'text' ? b.text : b.type === 'image' ? '[image]' : '')).join('\n');
  return '';
}

const READS_FILE = /^\s*(cat|head|tail|sed\s+-n|less|bat)\b/;

/** Shortened tool result: one line for file contents, a few lines otherwise. */
export function summariseResult(toolName, toolInput, content, isError) {
  const text = resultText(content).replace(/\r/g, '').trimEnd();
  const lines = text.split('\n').filter((l) => l.trim() !== '');
  if (lines.length === 0) return '  ↳ (no output)';
  const fileContents =
    toolName === 'Read' || (toolName === 'Bash' && READS_FILE.test(String(toolInput?.command ?? '')));
  if (fileContents && !isError) return `  ↳ (file contents, ${lines.length} lines)`;
  const shown = lines.slice(0, RESULT_LINES).map((l) => `  ↳ ${clip(l)}`);
  if (lines.length > RESULT_LINES) shown.push(`  ↳ … (${lines.length - RESULT_LINES} more lines)`);
  if (isError) shown[0] = shown[0].replace('↳ ', '↳ error: ');
  return shown.join('\n');
}

/** Renders parsed jsonl entries to unscrubbed Markdown. */
export function renderEntries(entries, { title = 'Transcript' } = {}) {
  const calls = new Map();
  const out = [];
  let role = null;
  let turns = 0;
  const heading = (r) => {
    if (r === role) return;
    role = r;
    out.push(`## ${r === 'user' ? 'User' : 'Assistant'}`);
  };
  for (const e of entries) {
    if (e.type !== 'user' && e.type !== 'assistant') continue;
    const blocks = blocksOf(e.message?.content);
    for (const b of blocks) {
      if (b.type === 'text' && b.text) {
        const text = e.type === 'user' ? stripReminders(b.text) : b.text.trim();
        if (!text) continue;
        heading(e.type);
        turns++;
        out.push(text);
      } else if (b.type === 'image') {
        heading(e.type);
        out.push('[image]');
      } else if (b.type === 'tool_use') {
        heading('assistant');
        calls.set(b.id, { name: b.name, input: b.input });
        out.push(describeToolCall(b.name, b.input));
      } else if (b.type === 'tool_result') {
        const call = calls.get(b.tool_use_id) ?? {};
        out.push(summariseResult(call.name, call.input, b.content, b.is_error));
      }
      // thinking blocks are left out on purpose
    }
  }
  const stamps = entries.map((e) => e.timestamp).filter(Boolean).sort();
  const span = stamps.length ? `${stamps[0]} to ${stamps[stamps.length - 1]}` : 'unknown';
  // Tool lines and result lines are consecutive; join them without blank lines inside a group.
  const body = out
    .map((s, i) => (i > 0 && /^(- \*\*|  ↳)/.test(s) && /^(- \*\*|  ↳)/.test(out[i - 1]) ? '\n' + s : '\n\n' + s))
    .join('')
    .replace(/^\n+/, '');
  return `# ${title}\n\n${span} · ${turns} turns\n\n${body}\n`;
}

export function parseJsonl(text) {
  const entries = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      entries.push(JSON.parse(line));
    } catch {
      // skip a damaged line rather than fail the export
    }
  }
  return entries;
}

// ---------- files ----------

/** Lists the transcripts to export for an input file: the session itself plus its subagents. */
export function collectInputs(input) {
  const inputs = [{ file: input, id: basename(input, '.jsonl'), title: `Session ${basename(input, '.jsonl').slice(0, 8)}` }];
  const subDir = join(dirname(input), basename(input, '.jsonl'), 'subagents');
  if (existsSync(subDir)) {
    for (const name of readdirSync(subDir).sort()) {
      if (!name.endsWith('.jsonl')) continue;
      const id = basename(name, '.jsonl');
      let meta = {};
      const metaFile = join(subDir, `${id}.meta.json`);
      if (existsSync(metaFile)) {
        try {
          meta = JSON.parse(readFileSync(metaFile, 'utf8'));
        } catch {
          meta = {};
        }
      }
      const label = [meta.agentType, meta.description].filter(Boolean).join(': ');
      inputs.push({
        file: join(subDir, name),
        id: `${basename(input, '.jsonl').slice(0, 8)}-${id}`,
        title: `Agent ${id.replace(/^agent-/, '')}${label ? ` (${label})` : ''}`,
      });
    }
  }
  return inputs;
}

export function exportTranscripts({ input, outDir, flags = [], engineOutput, home }) {
  const scrub = makeScrubber({ partnerRules: loadPartnerRules(engineOutput), home });
  mkdirSync(outDir, { recursive: true });
  const written = [];
  for (const item of collectInputs(input)) {
    const md = renderEntries(parseJsonl(readFileSync(item.file, 'utf8')), { title: item.title });
    const target = join(outDir, `${item.id}.md`);
    writeFileSync(target, scrubAndFlag(md, scrub, flags));
    written.push(target);
  }
  return written;
}

// ---------- CLI ----------

function parseArgs(argv) {
  const args = { positional: [], flags: [], engineOutput: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--flag') args.flags.push(...String(argv[++i] ?? '').split(','));
    else if (a.startsWith('--flag=')) args.flags.push(...a.slice(7).split(','));
    else if (a === '--engine-output') args.engineOutput = argv[++i];
    else args.positional.push(a);
  }
  args.flags = args.flags.map((f) => f.trim()).filter(Boolean);
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const [input, outDir] = args.positional;
  if (!input || !outDir) {
    console.error('Usage: node scripts/export-transcripts.mjs <session.jsonl> <outDir> [--flag word,word] [--engine-output dir]');
    process.exit(2);
  }
  const root = fileURLToPath(new URL('..', import.meta.url));
  try {
    const written = exportTranscripts({
      input: resolve(input),
      outDir: resolve(outDir),
      flags: args.flags,
      engineOutput: resolve(args.engineOutput ?? join(root, 'engine-output')),
    });
    console.log(`Exported ${written.length} transcript(s) to ${outDir}. Read each one before it goes in the repository.`);
  } catch (err) {
    console.error(`Export failed: ${err.message}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
