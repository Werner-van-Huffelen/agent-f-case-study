// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { resetGuideSessions } from '../../../src/screens/guide/session';
import { groupDecisions } from '../../../src/domain';
import type { DecisionGroup } from '../../../src/domain';
import { createTranslator, loadProfile, resolvePriorityRules } from '../../../src/profile';
import { loadBooksOnce, savedAs } from '../../app/helpers';
import { visibleWords, wordCount } from './words';

// The content rules of CLAUDE.md as tests: about 80 words on a screen before anything is expanded, intro
// lines of at most ten words, and no placeholder or missing string anywhere in what a screen renders.

const BUDGET = 90; // "about 80"
// The arrival is the import summary: a table of records, key figures and four steps with a line each.
// Werner raised its limit (28 Nov, decision 143); it still may not grow past this.
const ARRIVAL_BUDGET = 240; // 210 (decision 143), plus the company details card (decision 146)
// Home is the same overview since decision 145.
// The hand-over carries what is handed over (records, figures, answers): Werner raised it to 120 (28 Nov, decision 198).
const HANDOVER_BUDGET = 120;
const budgetOf = (name: string) => (name === 'arrival' || name === 'home' ? ARRIVAL_BUDGET : name === 'hand-over' ? HANDOVER_BUDGET : BUDGET);
const profile = loadProfile('nordlicht');
const customers = ['nordlicht', 'example-saas'];

beforeEach(() => {
  resetGuideSessions();
});
afterEach(cleanup);

async function show(hash: string, role: string, extra: Record<string, unknown> = {}, customer = 'nordlicht') {
  window.history.replaceState(null, '', `/${customer === 'nordlicht' ? '' : `?customer=${customer}`}${hash}`);
  render(<App load={loadBooksOnce} storage={savedAs(customer, { role, completed: [0, 1, 2], step: 2, ...extra })} />);
  await screen.findByRole('main');
  await new Promise((resolve) => setTimeout(resolve, 20));
  return document.querySelector('main')!;
}

const hashOf = (group: DecisionGroup) => `#/decisions/${encodeURIComponent(group.id)}`;

describe('words visible before anything is expanded', () => {
  it('stay at about 80 per screen for the finance lead', async () => {
    const groups = groupDecisions(await loadBooksOnce(), resolvePriorityRules(profile));
    const biggest = groups.reduce((a, g) => (g.count > a.count ? g : a));
    const screens: [string, () => Promise<Element>][] = [
      ['home', () => show('#/home', 'finance_lead')],
      ['the review briefing', () => show('#/decisions', 'finance_lead', { step: 3 })],
      ['a question card', () => show(hashOf(groups[0]), 'finance_lead', { step: 3 })],
      ['a whole-group card', () => show(hashOf(biggest), 'finance_lead', { step: 3 })],
      ['arrival', () => show('#/arrival', 'finance_lead', { step: 1, completed: [0, 1] })],
      ['hand-over', () => show('#/handover', 'finance_lead', { step: 5, completed: [0, 1, 2, 3, 4] })],
    ];
    for (const [name, open] of screens) {
      const root = await open();
      // The review is a thread: its words are the conversation's; the composer and its five chips stand there all the time.
      const words = visibleWords(root.querySelector('[role="log"]') ?? root);
      expect(words, `${name}: ${words} words`).toBeLessThanOrEqual(budgetOf(name));
      cleanup();
    }
  });

  it('stay at about 80 per screen for the tax advisor, who reads the same screens', async () => {
    const screens: [string, () => Promise<Element>][] = [
      ['home', () => show('#/home', 'tax_advisor')],
      ['decision record', () => show('#/decisions', 'tax_advisor', { step: 3 })],
      ['arrival', () => show('#/arrival', 'tax_advisor', { step: 1, completed: [0, 1] })],
      ['hand-over', () => show('#/handover', 'tax_advisor', { step: 5, completed: [0, 1, 2, 3, 4] })],
    ];
    for (const [name, open] of screens) {
      const words = visibleWords(await open());
      expect(words, `${name}: ${words} words`).toBeLessThanOrEqual(budgetOf(name));
      cleanup();
    }
  });

  it('puts the details behind a toggle: the home has no finding text until one is opened', async () => {
    const main = await show('#/home', 'finance_lead');
    expect(main.textContent!.length).toBeGreaterThan(0);
    expect(visibleWords(main)).toBeLessThan(wordCount(main.textContent!));
  });
});

describe('intro lines', () => {
  it('are ten words or fewer', () => {
    const t = createTranslator(profile, { dev: false }).t;
    const intros = [
      t('handover.lead'),
      t('arrival.lead'),
      t('decisions.list.lead', { open: 168, groups: 11 }),
      t('decisions.list.leadDone'),
      t('decisions.record.lead'),
      t('welcome.lead'),
      t('home.next.doNow.line'),
      t('home.next.open.line'),
    ];
    for (const intro of intros) expect(wordCount(intro), intro).toBeLessThanOrEqual(10);
  });
});

describe('no screen shows a placeholder or a missing string', () => {
  const unfilled = /\{[\w.]+\}|\[[A-Za-z][\w.]*\]/g;

  it('on any screen, for any role, in either customer, with everything opened', async () => {
    const books = await loadBooksOnce();
    const groups = groupDecisions(books, resolvePriorityRules(profile));
    const hashes = ['#/home', '#/decisions', '#/arrival', '#/handover', ...groups.map(hashOf)];
    for (const customer of customers) {
      for (const role of ['finance_lead', 'tax_advisor']) {
        for (const hash of hashes) {
          const main = await show(hash, role, { step: 3 }, customer);
          expect(main.textContent!.match(unfilled) ?? [], `${customer} ${role} ${hash}`).toEqual([]);
          cleanup();
        }
      }
      const owner = await show('#/home', 'owner', {}, customer);
      expect(owner.textContent!.match(unfilled) ?? [], `${customer} owner home`).toEqual([]);
      cleanup();
    }
  }, 120_000);
});
