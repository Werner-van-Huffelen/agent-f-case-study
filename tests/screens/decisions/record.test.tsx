// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { candidateRecords, groupDecisions, buildBooks } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
import { titleParams } from '../../../src/screens/decisions/model';
import { formatDate } from '../../../src/screens/lineage/shared';
import { wordCount } from '../content/words';
import { loadBooksOnce } from '../../app/helpers';
import { copy, groupHash, renderDecisions } from './helpers';

let books: Books;
let groups: DecisionGroup[];
beforeAll(async () => {
  books = await loadBooksOnce();
  groups = groupDecisions(books, resolvePriorityRules(loadProfile('nordlicht')));
});
afterEach(cleanup);

const byKind = (kind: string) => groups.find((g) => g.kind === kind)!;
/** The title of a group's detail: the question as the review asks it. */
const titleOf = (g: DecisionGroup) => copy(`review.question.${g.kind}`, { ...titleParams(books, g), count: g.count });
const answered = (ids: string[], option: string, by = 'finance_lead') => Object.fromEntries(ids.map((id) => [id, { option, by, at: '2026-11-25T09:30:00.000Z' }]));
const financeLead = copy('role.finance_lead.name').toLowerCase(); // as it reads in a sentence

describe('the decision record', () => {
  const record = (extra = {}) => renderDecisions({ role: 'tax_advisor', ...extra });

  it('lists the 11 groups of the record for a role that decides nothing and reads no books, with no card and no control', async () => {
    renderDecisions({ role: 'owner' });
    await screen.findByRole('heading', { level: 1, name: copy('shell.nav.record') });
    expect(document.querySelectorAll('.ds-button--cta')).toHaveLength(0);
    expect(document.querySelectorAll('.ds-decisions__item')).toHaveLength(11);
    expect(document.body.textContent).toContain(copy('decisions.record.section.open', { role: financeLead }));
  });

  it('lists every group as a read-only record for a role that cannot decide, with no way to answer', async () => {
    const rounding = byKind('roundingDifference');
    renderDecisions({ role: 'owner', state: { decisions: answered(rounding.decisionIds, 'use_net_plus_vat') } });
    expect(await screen.findByRole('heading', { level: 1, name: copy('shell.nav.record') })).toBeTruthy();
    expect(document.body.textContent).toContain(copy('decisions.record.lead'));
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: copy('decisions.confirm') })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Undo/  })).toBeNull();
    expect(document.body.textContent).toContain(copy('decisions.record.section.open', { role: financeLead }));
  });

  it('shows what was decided, by whom, when and with what effect', async () => {
    const group = byKind('roundingDifference');
    record({ hash: groupHash(group.id), state: { decisions: answered(group.decisionIds, 'use_net_plus_vat') } });
    expect(await screen.findByRole('heading', { level: 1, name: titleOf(group) })).toBeTruthy();
    const option = books.decisionById.get(group.decisionIds[0])!.options.find((o) => o.id === 'use_net_plus_vat')!;
    // One line per answer; who, when and the effect are in its expanded row.
    expect(document.body.textContent).toContain(copy('decisions.answered.progress', { done: group.count, total: group.count }));
    fireEvent.click(document.querySelector('.ds-decisions__done-toggle')!);
    const text = document.body.textContent!;
    expect(text).toContain(option.label);
    expect(text).toContain(copy('role.finance_lead.name'));
    expect(text).toContain(new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date('2026-11-25T09:30:00.000Z')).split(',')[0]);
    expect(text).toContain(copy('effect.roundingDifference.useNetPlusVat'));
    expect(screen.queryByRole('button', { name: copy('decisions.confirm.batch', { count: group.count }) })).toBeNull();
  });

  it('shows an open group as open with the finance lead', async () => {
    const group = byKind('overpayment');
    record({ hash: groupHash(group.id) });
    expect(await screen.findByRole('heading', { level: 1, name: titleOf(group) })).toBeTruthy();
    expect(document.body.textContent).toContain(copy('decisions.record.openCount', { open: group.count, count: group.count, role: financeLead }));
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('never shows bank or contact details to a role that may not see them', async () => {
    const group = byKind('possibleDuplicatePartner');
    const partner = books.partnerById.get(books.decisionById.get(group.decisionIds[0])!.references[0].partner!)!;
    record({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    expect(document.body.textContent).not.toContain(partner.iban);
    expect(document.body.textContent).not.toContain(partner.email);
  });

  it('keeps a payment\'s details from a read-only role', async () => {
    const group = byKind('unmatchedReceipt');
    const decision = books.decisionById.get(group.decisionIds[0])!;
    const transaction = books.transactionById.get(decision.references.find((r) => r.transaction)!.transaction!)!;
    // A read-only role never gets to the payment's details on this screen at all.
    record({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    expect(screen.queryByRole('button', { name: copy('decisions.evidence.title') })).toBeNull();
    expect(document.body.textContent).not.toContain(transaction.reference);
  });
});

describe('the record lists what was answered (Q14)', () => {
  it('shows a progress line and one row per answer that names its payment and its result, without an Undo', async () => {
    const group = byKind('unmatchedReceipt');
    const done = group.decisionIds.slice(0, 3);
    const best = done.map((id) => candidateRecords(books, id, 'assign_invoice')[0]?.recordId);
    const decisions = Object.fromEntries(done.map((id, i) => [id, { option: 'assign_invoice', by: 'finance_lead', at: `2026-11-25T09:3${i}:00.000Z`, ...(best[i] ? { value: best[i] } : {}) }]));
    renderDecisions({ role: 'tax_advisor', hash: groupHash(group.id), state: { decisions } });
    expect(await screen.findByText(copy('decisions.answered.progress', { done: 3, total: group.count }))).toBeTruthy();
    const rows = Array.from(document.querySelectorAll('.ds-decisions__done-row'));
    expect(rows).toHaveLength(3);
    done.forEach((id, i) => {
      const transaction = books.transactionById.get(books.decisionById.get(id)!.references.find((r) => r.transaction)!.transaction!)!;
      expect(rows[i].textContent).toContain(formatDate(transaction.booking_date, 'de-DE'));
      if (best[i]) expect(rows[i].textContent).toContain(best[i]);
      expect(within(rows[i] as HTMLElement).queryByRole('button', { name: /^Undo/ })).toBeNull();
    });
  });

  it('keeps a batch answer as one row', async () => {
    const group = byKind('overpayment');
    renderDecisions({ role: 'tax_advisor', hash: groupHash(group.id), state: { decisions: answered(group.decisionIds, 'keep_as_credit') } });
    await screen.findByText(copy('decisions.answered.progress', { done: group.count, total: group.count }));
    expect(document.querySelectorAll('.ds-decisions__done-row')).toHaveLength(1);
    expect(document.querySelector('.ds-decisions__done-row')!.textContent).toContain(copy('decisions.answered.batch.payments', { count: group.count, option: books.decisionById.get(group.decisionIds[0])!.options.find((o) => o.id === 'keep_as_credit')!.label }));
  });
});

describe('review fixes', () => {
  it('shows the real currency of the amounts the engine labelled in the wrong one, with the reason', async () => {
    const group = groups.find((g) => g.decisionIds.includes('D0109'))!;
    renderDecisions({ role: 'tax_advisor', hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    fireEvent.click(screen.getByRole('button', { name: copy('decisions.applies.show.invoices', { count: group.count }) }));
    // The table pages by ten: go to the page that holds D0109.
    const pages = Math.floor(group.questions.findIndex((q) => q.decisionId === 'D0109') / 10);
    for (let i = 0; i < pages; i++) fireEvent.click(screen.getAllByRole('button', { name: copy('decisions.table.next') })[0]);
    expect(document.body.textContent).toContain(copy('decisions.amount.mislabelled', { labelled: 'EUR', actual: 'USD' }));
  });
});

describe('states', () => {
  it('shows an empty state when there are no questions at all', async () => {
    const empty = async (): Promise<Books> => buildBooks({ ...books, decisions: [] });
    renderDecisions({ role: 'tax_advisor', load: empty });
    expect(await screen.findByText(copy('decisions.empty.title'))).toBeTruthy();
  });

  it('keeps the intro lines to ten words or fewer', () => {
    expect(wordCount(copy('decisions.list.lead', { open: 168, groups: 11 }))).toBeLessThanOrEqual(10);
    expect(wordCount(copy('decisions.list.leadDone'))).toBeLessThanOrEqual(10);
    expect(wordCount(copy('decisions.record.lead'))).toBeLessThanOrEqual(10);
  });

  it('has every string it uses, for both customers, on the record and on every group', async () => {
    for (const customer of ['nordlicht', 'example-saas']) {
      for (const hash of ['#/decisions', ...groups.map((g) => groupHash(g.id))]) {
        renderDecisions({ customer, role: 'tax_advisor', hash });
        await screen.findByRole('heading', { level: 1 });
        const text = document.body.textContent!;
        expect(text.match(/\[[A-Za-z][\w.]*\]/g) ?? [], `${customer} ${hash}: missing strings`).toEqual([]);
        expect(text.match(/\{[\w.]+\}/g) ?? [], `${customer} ${hash}: unfilled placeholders`).toEqual([]);
        cleanup();
      }
    }
  }, 60_000);
});
