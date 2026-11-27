// Tests for scripts/export-transcripts.mjs. Everything here is synthetic: made-up partners,
// made-up sessions, made-up addresses. No real transcript or engine-output record is used.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error the script is plain JavaScript without type declarations
import { exportTranscripts, makeScrubber, scrubAndFlag } from '../../scripts/export-transcripts.mjs';

const HOME = '/Users/jane.doe';
const rules = [
  { value: 'Zebra Fasteners GmbH', placeholder: '[PARTNER K99001]' },
  { value: 'Pat Example', placeholder: '[PARTNER K99001]' },
];
const scrub = makeScrubber({ partnerRules: rules, home: HOME });

const line = (o: unknown) => JSON.stringify(o);

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'export-transcripts-'));
  const engine = join(root, 'engine-output');
  mkdirSync(engine);
  writeFileSync(
    join(engine, 'partners.json'),
    JSON.stringify([
      { id: 'K99001', name: 'Zebra Fasteners GmbH', contact_person: 'Pat Example', iban: 'DE89370400440532013000', email: 'pat@zebra.example', vat_id: 'DE123456789' },
    ]),
  );
  const proj = join(root, 'proj');
  mkdirSync(join(proj, 'sess1', 'subagents'), { recursive: true });
  const long = Array.from({ length: 40 }, (_, i) => `row ${i}`).join('\n');
  writeFileSync(
    join(proj, 'sess1.jsonl'),
    [
      line({ type: 'queue-operation' }),
      line({ type: 'user', timestamp: '2026-11-01T10:00:00Z', message: { role: 'user', content: 'Check Zebra Fasteners GmbH, mail jane@home.example, see /Users/jane.doe/work/a.ts' } }),
      line({ type: 'assistant', timestamp: '2026-11-01T10:00:05Z', message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'SECRET THOUGHT' }, { type: 'text', text: 'Looking.' }, { type: 'tool_use', id: 't1', name: 'Read', input: { file_path: '/Users/jane.doe/work/a.ts' } }] } }),
      line({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: long }] } }),
      line({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 't2', name: 'Bash', input: { command: 'npm test', description: 'Run the tests' } }] } }),
      line({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't2', content: long }] } }),
      line({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Paid to DE89 3704 0044 0532 0130 00.\n\nThe code word is pineapple here.\n\nAll fine.' }] } }),
      'not json at all',
    ].join('\n'),
  );
  writeFileSync(
    join(proj, 'sess1', 'subagents', 'agent-abc.jsonl'),
    line({ type: 'user', message: { role: 'user', content: '<system-reminder>private memory</system-reminder>Do the thing for Pat Example' } }),
  );
  writeFileSync(join(proj, 'sess1', 'subagents', 'agent-abc.meta.json'), JSON.stringify({ agentType: 'general-purpose', description: 'Q1 helper' }));
  return { root, engine, input: join(proj, 'sess1.jsonl') };
}

describe('scrubbing', () => {
  it('replaces IBANs with and without spaces', () => {
    expect(scrub('a DE89370400440532013000 b')).toBe('a [IBAN] b');
    expect(scrub('a GB29 NWBK 6016 1331 9268 19 b')).toBe('a [IBAN] b');
  });
  it('replaces any e-mail address, including the user own', () => {
    expect(scrub('jane.doe+x@gmail.com and a@b.co.uk')).toBe('[E-MAIL] and [E-MAIL]');
  });
  it('replaces partner names case-insensitively, with the partner id', () => {
    expect(scrub('zebra fasteners gmbh and Pat Example')).toBe('[PARTNER K99001] and [PARTNER K99001]');
  });
  it('shortens home paths to ~', () => {
    expect(scrub('/Users/jane.doe/Documents/x and /Users/someone/y')).toBe('~/Documents/x and ~/y');
    expect(scrub('-Users-jane-doe-Documents-p')).toBe('-~-Documents-p');
  });
});

describe('flagging', () => {
  it('marks paragraphs that contain a flag word and leaves the rest', () => {
    const out = scrubAndFlag('one\n\nhas Pineapple inside\n\nthree', scrub, ['pineapple']);
    expect(out).toBe('one\n\n> [REVIEW]\nhas Pineapple inside\n\nthree\n');
  });
  it('keeps fenced code together', () => {
    const out = scrubAndFlag('```\na\n\nsecretword\n```\n\nnext', scrub, ['secretword']);
    expect(out).toBe('> [REVIEW]\n```\na\n\nsecretword\n```\n\nnext\n');
  });
});

describe('export', () => {
  it('writes one scrubbed file per session and per subagent', () => {
    const { root, engine, input } = fixture();
    const outDir = join(root, 'out');
    const written = exportTranscripts({ input, outDir, flags: ['pineapple'], engineOutput: engine, home: HOME });
    expect(readdirSync(outDir).sort()).toEqual(['sess1-agent-abc.md', 'sess1.md']);
    expect(written).toHaveLength(2);

    const session = readFileSync(join(outDir, 'sess1.md'), 'utf8');
    expect(session).toContain('## User');
    expect(session).toContain('## Assistant');
    expect(session).toContain('[PARTNER K99001]');
    expect(session).toContain('[E-MAIL]');
    expect(session).toContain('[IBAN]');
    expect(session).toContain('~/work/a.ts');
    expect(session).not.toMatch(/Zebra|jane@|jane\.doe|DE89|370400/i);
    expect(session).not.toContain('SECRET THOUGHT');
    // tool calls are one line each
    expect(session).toContain('- **Read** ~/work/a.ts');
    expect(session).toContain('- **Bash** Run the tests');
    // file contents collapse to one line; other output to a few lines
    expect(session).toContain('(file contents, 40 lines)');
    expect(session).toContain('↳ … (37 more lines)');
    expect(session).not.toContain('row 10');
    // flagged paragraph
    expect(session).toContain('> [REVIEW]\nThe code word is pineapple here.');
    expect(session).not.toContain('> [REVIEW]\nAll fine');

    const agent = readFileSync(join(outDir, 'sess1-agent-abc.md'), 'utf8');
    expect(agent).toContain('general-purpose: Q1 helper');
    expect(agent).toContain('[system reminder omitted]');
    expect(agent).not.toContain('private memory');
    expect(agent).toContain('[PARTNER K99001]');
  });
});
