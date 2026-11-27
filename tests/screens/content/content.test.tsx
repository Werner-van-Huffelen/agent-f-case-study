// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { resetQuickCheck } from '../../../src/screens/home/answers';
import { resetGuideSessions } from '../../../src/screens/guide/session';
import { groupDecisions } from '../../../src/domain';
import type { DecisionGroup } from '../../../src/domain';
import { createTranslator, loadProfile, resolvePriorityRules } from '../../../src/profile';
import { loadBooksOnce, savedAs } from '../../app/helpers';
import { visibleWords, wordCount } from './words';

// The content rules of CLAUDE.md as tests: about 80 words on a screen before anything is expanded, intro
// lines of at most ten words, and no placeholder or missing string anywhere in what a screen renders.

const BUDGET = 90; // "about 80"
const profile = loadProfile('nordlicht');
const customers = ['nordlicht', 'example-saas'];

beforeEach(() => {
  resetQuickCheck();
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
const answeredBefore = (groups: DecisionGroup[], rank: number) =>
  Object.fromEntries(groups.filter((g) => g.rank < rank).flatMap((g) => g.decisionIds).map((id) => [id, { option: 'x', by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' }]));

describe('words visible before anything is expanded', () => {
  it('stay at about 80 per screen for the finance lead', async () => {
    const groups = groupDecisions(await loadBooksOnce(), resolvePriorityRules(profile));
    const biggest = groups.reduce((a, g) => (g.count > a.count ? g : a));
    const screens: [string, () => Promise<Element>][] = [
      ['home', () => show('#/home', 'finance_lead')],
      ['to review', () => show('#/decisions', 'finance_lead', { step: 3 })],
      ['a group of one', () => show(hashOf(groups[0]), 'finance_lead', { step: 3 })],
      ['the biggest group', () => show(hashOf(biggest), 'finance_lead', { step: 3 })],
      ['arrival', () => show('#/arrival', 'finance_lead', { step: 1, completed: [0, 1] })],
      ['hand-over', () => show('#/handover', 'finance_lead', { step: 5, completed: [0, 1, 2, 3, 4] })],
    ];
    for (const [name, open] of screens) {
      const root = await open();
      if (name === 'to review') {
        // The priority list is scanned, not read (Q9): its rows are held to a budget of their own, one line each.
        const rows = Array.from(root.querySelectorAll('.ds-decisions__item'));
        expect(rows.length).toBeGreaterThan(0);
        for (const row of rows) expect(wordCount(row.textContent ?? ''), row.textContent ?? '').toBeLessThanOrEqual(22);
        const copyOf = root.cloneNode(true) as Element;
        copyOf.querySelectorAll('.ds-decisions__rows').forEach((list) => list.remove());
        const words = visibleWords(copyOf);
        expect(words, `${name} without its rows: ${words} words`).toBeLessThanOrEqual(BUDGET);
      } else {
        const words = visibleWords(root);
        expect(words, `${name}: ${words} words`).toBeLessThanOrEqual(BUDGET);
      }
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
      expect(words, `${name}: ${words} words`).toBeLessThanOrEqual(BUDGET);
      cleanup();
    }
  });

  it('stay at about 80 in the guide, whichever group it asks about', async () => {
    const groups = groupDecisions(await loadBooksOnce(), resolvePriorityRules(profile));
    for (const group of groups) {
      await show('#/decisions', 'finance_lead', { step: 3, guideOpen: true, decisions: answeredBefore(groups, group.rank) });
      const words = visibleWords(document.querySelector('.ds-guide')!);
      expect(words, `guide on ${group.kind}: ${words} words`).toBeLessThanOrEqual(BUDGET);
      cleanup();
    }
  }, 60_000);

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

  it('in the guide, whichever group it asks about, and in what it says after an answer', async () => {
    const groups = groupDecisions(await loadBooksOnce(), resolvePriorityRules(profile));
    for (const customer of customers) {
      for (const group of groups) {
        await show('#/decisions', 'finance_lead', { step: 3, guideOpen: true, decisions: answeredBefore(groups, group.rank) }, customer);
        const guide = document.querySelector('.ds-guide')!;
        expect(guide.textContent!.match(unfilled) ?? [], `${customer} guide on ${group.kind}`).toEqual([]);
        cleanup();
      }
    }
  }, 120_000);
});
