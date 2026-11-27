// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { candidateRecords, decisionEffect, groupDecisions, buildBooks } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { formatMoney, toCents } from '../../../src/data/money';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
import { combineEffects, suggestionSpread, titleParams, waitingOn } from '../../../src/screens/decisions/model';
import { formatDate } from '../../../src/screens/lineage/shared';
import { visibleText, wordCount } from '../content/words';
import { loadBooksOnce } from '../../app/helpers';
import { copy, groupHash, renderDecisions, saved, where } from './helpers';

let books: Books;
let groups: DecisionGroup[];
beforeAll(async () => {
  books = await loadBooksOnce();
  groups = groupDecisions(books, resolvePriorityRules(loadProfile('nordlicht')));
});
afterEach(cleanup);

const byKind = (kind: string) => groups.find((g) => g.kind === kind)!;
const titleOf = (g: DecisionGroup) => copy(g.titleKey, titleParams(books, g));
const money = (cents: number, currency = 'EUR') => formatMoney(cents, currency, 'de-DE');
/** A text matcher that treats the no-break spaces of formatted money like ordinary ones. */
const textOf = (expected: string) => (content: string) => content.replace(/\s+/g, ' ') === expected.replace(/\s+/g, ' ');
const answered = (ids: string[], option: string, by = 'finance_lead') => Object.fromEntries(ids.map((id) => [id, { option, by, at: '2026-11-25T09:30:00.000Z' }]));
const radio = (name: RegExp | string) => screen.findByRole('radio', { name });
const button = (name: RegExp | string) => screen.findByRole('button', { name });
const financeLead = copy('role.finance_lead.name').toLowerCase(); // as it reads in a sentence
const confirmCount = (count: number) => copy('decisions.confirm.batch', { count });

describe('the list of groups', () => {
  const rowsOf = () => Array.from(document.querySelectorAll('.ds-decisions__item'));
  const titleOfRow = (row: Element) => row.querySelector('.ds-decisions__row-title')!.textContent;

  it('lists the 11 groups in the domain order, in the sections Do now, Next and Can wait', async () => {
    renderDecisions();
    expect(await screen.findByRole('heading', { level: 1, name: copy('shell.nav.review') })).toBeTruthy();
    const items = rowsOf();
    expect(items).toHaveLength(11);
    // Inside each urgency section the domain's order holds; the sections follow the labels.
    const expected = (['doNow', 'next', 'canWait'] as const).flatMap((label) => groups.filter((g) => g.label === label)).map(titleOf);
    expect(items.map(titleOfRow)).toEqual(expected);
    for (const label of ['doNow', 'next', 'canWait']) expect(screen.getByRole('heading', { name: new RegExp(copy(`urgency.label.${label}`)) })).toBeTruthy();
    expect(document.body.textContent).toContain(copy('decisions.list.lead', { open: 168, groups: 11 }));
  });

  it('gives every row its category, its money at risk or why there is none, and a score bar', async () => {
    renderDecisions();
    await screen.findByRole('heading', { level: 1 });
    for (const group of groups) {
      const row = rowsOf().find((item) => titleOfRow(item) === titleOf(group))!;
      expect(row.textContent).toContain(copy(`shell.tier.${group.tier}`));
      const bar = row.querySelector('progress')!;
      expect(Number(bar.getAttribute('value'))).toBe(group.topScore);
      const risk = row.querySelector('.ds-decisions__row-risk')!;
      expect(risk.textContent!.length).toBeGreaterThan(0);
      if (group.canApplyToAll && group.count > 1) expect(row.textContent).toContain(copy('decisions.quick'));
    }
    const noTax = groups.find((g) => g.questions[0].moneyReasonKey === 'urgency.moneyAtRisk.none.vatCharged');
    if (noTax) expect(rowsOf().find((item) => titleOfRow(item) === titleOf(noTax))!.textContent).toContain(copy('decisions.row.noTax'));
  });

  it('says what a row waits on under its title', async () => {
    renderDecisions();
    await screen.findByRole('heading', { level: 1 });
    const group = byKind('overpayment');
    const blockers = waitingOn(groups, group, {});
    const row = rowsOf().find((item) => titleOfRow(item) === titleOf(group))!;
    expect(row.querySelector('.ds-decisions__row-waits')!.textContent).toBe(copy('decisions.row.waits', { titles: blockers.map(titleOf).join(', ') }));
  });

  it('leads with a card that names the Do now questions, their money and the minutes, and the one coral button', async () => {
    renderDecisions();
    await screen.findByRole('heading', { level: 1 });
    const doNow = groups.filter((g) => g.label === 'doNow');
    const questions = doNow.reduce((sum, g) => sum + g.count, 0);
    const card = within(document.querySelector('.ds-decisions__focus') as HTMLElement);
    expect(card.getByRole('heading').textContent).toMatch(new RegExp(`^${questions} `));
    const risk = doNow.flatMap((g) => g.questions).reduce((sum, q) => sum + (q.moneyAtRisk?.cents ?? 0), 0);
    if (risk > 0) expect(document.querySelector('.ds-decisions__focus')!.textContent!.replace(/\s/g, ' ')).toContain(money(risk).replace(/\s/g, ' '));
    const start = card.getByRole('button');
    expect(start.className).toContain('cta');
    fireEvent.click(start);
    expect(window.location.hash).toBe(groupHash(doNow[0].id));
    expect(document.querySelectorAll('.ds-button--cta').length).toBeLessThanOrEqual(1);
  });

  it('names the next group when nothing is Do now, and leads on when everything is answered', async () => {
    const doNowIds = groups.filter((g) => g.label === 'doNow').flatMap((g) => g.decisionIds);
    renderDecisions({ state: { decisions: answered(doNowIds, 'x') } });
    await screen.findByRole('heading', { level: 1 });
    const next = groups.find((g) => g.label !== 'doNow')!;
    expect(document.querySelector('.ds-decisions__focus')!.textContent).toContain(titleOf(next));
    cleanup();
    renderDecisions({ state: { decisions: answered(groups.flatMap((g) => g.decisionIds), 'x') } });
    await screen.findByRole('heading', { level: 1 });
    expect(document.querySelector('.ds-decisions__focus')!.textContent).toContain(copy('decisions.focus.done'));
  });

  it('gives the tax advisor the same list as a record, without the card or any control', async () => {
    renderDecisions({ role: 'tax_advisor' });
    await screen.findByRole('heading', { level: 1, name: copy('shell.nav.record') });
    expect(document.querySelector('.ds-decisions__focus')).toBeNull();
    expect(document.querySelectorAll('.ds-button--cta')).toHaveLength(0);
    expect(rowsOf()).toHaveLength(11);
    expect(document.body.textContent).toContain(copy('decisions.record.section.open', { role: financeLead }));
  });

  it('gives a cut title its full text as a tooltip, so only the title ever gives way', async () => {
    renderDecisions();
    await screen.findByRole('heading', { level: 1 });
    const title = document.querySelector('.ds-decisions__row-title')!;
    expect(title.getAttribute('title')).toBe(title.textContent);
  });

  it('keeps the intro line to ten words or fewer', async () => {
    renderDecisions();
    await screen.findByRole('heading', { level: 1 });
    expect(wordCount(copy('decisions.list.lead', { open: 168, groups: 11 }))).toBeLessThanOrEqual(10);
    expect(wordCount(copy('decisions.list.leadDone'))).toBeLessThanOrEqual(10);
    expect(wordCount(copy('decisions.record.lead'))).toBeLessThanOrEqual(10);
  });

  it('puts an answered group under Done, and opens a group on click', async () => {
    const rounding = byKind('roundingDifference');
    const { container } = renderDecisions({ state: { decisions: answered(rounding.decisionIds, 'use_net_plus_vat') } });
    const done = await screen.findByRole('button', { name: new RegExp(`^${copy('decisions.section.done')}`) });
    expect(done.textContent).toContain('1');
    fireEvent.click(done);
    fireEvent.click(await button(new RegExp(titleOf(rounding).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))));
    expect(where(container)).toBe(`decisions|${rounding.id}|`);
  });

  it('says what a group waits on in its reasons, by the groups it waits for, until they are answered', async () => {
    const group = byKind('overpayment');
    const blockers = waitingOn(groups, group, {});
    expect(blockers.length).toBeGreaterThan(0);
    const waiting = copy('urgency.reason.waitingOn', { ids: blockers.map(titleOf).join(', ') });
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    expect(document.body.textContent).toContain(waiting);
    // The reasons are on demand, not on the page.
    expect(visibleText(document.body)).not.toContain(waiting);
    cleanup();
    renderDecisions({ hash: groupHash(group.id), state: { decisions: Object.assign({}, ...blockers.map((b) => answered(b.decisionIds, b.suggestedOption ?? 'x'))) } });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    expect(document.body.textContent).not.toContain(copy('urgency.reason.waitingOn', { ids: '' }).split(' ')[0] + ' ' + blockers.map(titleOf)[0]);
  });
});

describe('a group in detail', () => {
  it('says what the question is, why it is here, and what it applies to, with every amount opening its lineage', async () => {
    const group = byKind('overpayment');
    const { container } = renderDecisions({ hash: groupHash(group.id) });
    expect(await screen.findByRole('heading', { level: 1, name: titleOf(group) })).toBeTruthy();
    expect(document.body.textContent).toContain(copy(group.whyKey, titleParams(books, group)));
    expect(document.body.textContent).toContain(copy('decisions.applies.payments', { count: group.count }));
    fireEvent.click(screen.getByRole('button', { name: copy('decisions.applies.show.payments', { count: group.count }) }));
    const first = books.decisionById.get(group.questions[0].decisionId)!;
    const transaction = books.transactionById.get(first.references[0].transaction!)!;
    const shown = money(toCents(first.amount_affected!.amount), first.amount_affected!.currency);
    const amount = screen.getAllByRole('button').find((b) => b.classList.contains('ds-amount') && textOf(shown)(b.querySelector('.ds-amount__value')!.textContent!))!;
    fireEvent.click(amount);
    expect(where(container)).toBe(`decisions|${group.id}|transaction:${transaction.id}`);
  });

  it('marks amounts that depend on an open question as provisional', async () => {
    renderDecisions({ hash: groupHash(byKind('roundingDifference').id) });
    await screen.findByRole('heading', { level: 1 });
    expect(document.body.textContent).toContain(copy('decisions.amount.provisional'));
  });

  it('shows how often each account was suggested for a classification group, and asks for one account for all of it', async () => {
    const group = byKind('uncertainClassification');
    renderDecisions({ hash: groupHash(group.id) });
    expect(await screen.findByRole('heading', { level: 1, name: titleOf(group) })).toBeTruthy();
    expect(document.body.textContent).toContain(copy('decisions.applies.invoices', { count: group.count }));
    expect(screen.getByRole('button', { name: copy('decisions.applies.show.invoices', { count: group.count }) })).toBeTruthy();
    expect(document.body.textContent).toContain(copy('decisions.spread.lead', { count: group.count, accounts: suggestionSpread(books, group.decisionIds).length }));
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(books.decisionById.get(group.decisionIds[0])!.options.length);
    for (const input of radios) {
      const option = (input as HTMLInputElement).value;
      const count = group.decisionIds.filter((id) => books.decisionById.get(id)!.suggested_option === option).length;
      const text = input.closest('label')!.textContent!;
      if (count > 0) expect(text).toContain(copy('decisions.suggested.count', { count }));
      else expect(text).not.toContain(copy('decisions.suggested.count', { count: 0 }));
      expect((input as HTMLInputElement).checked).toBe(false); // nothing is chosen for the customer
    }
    expect((await button(confirmCount(group.count))).hasAttribute('disabled')).toBe(true);
  });

  it('preselects the engine suggestion when there is one, and does not record it', async () => {
    const group = byKind('overpayment');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    expect(((await radio(/keep/i)) as HTMLInputElement).checked).toBe(true);
    expect(saved(storage).decisions).toEqual({});
  });

  it('shows the effect on the books, before and after, before anything is confirmed', async () => {
    const group = byKind('uncertainClassification');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1 });
    const first = books.decisionById.get(group.decisionIds[0])!;
    const current = books.invoiceById.get(first.references[0].invoice!)!.classification.account;
    const choice = first.options.find((o) => o.id !== current)!.id;
    fireEvent.click(await radio(new RegExp(choice)));
    fireEvent.click(await button(copy('decisions.effect.title')));
    const effect = within(await screen.findByRole('region', { name: copy('decisions.effect.title') }));
    const combined = combineEffects(group.decisionIds.map((id) => decisionEffect(books, id, choice)));
    const target = combined.totals.find((t) => t.account === choice)!;
    expect(effect.getByText(textOf(money(target.before.cents)))).toBeTruthy();
    expect(effect.getByText(textOf(money(target.after.cents)))).toBeTruthy();
    expect(effect.getByText(copy('decisions.effect.before'))).toBeTruthy();
    expect(effect.getByText(copy('decisions.effect.after'))).toBeTruthy();
    expect(saved(storage).decisions).toEqual({});
  });

  it('says plainly what cannot be derived', async () => {
    const group = byKind('roundingDifference');
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1 });
    fireEvent.click(await radio(/export/i));
    fireEvent.click(await button(copy('decisions.effect.title')));
    const effect = within(await screen.findByRole('region', { name: copy('decisions.effect.title') }));
    expect(effect.getByText(copy('effect.unknown.roundingAccount'))).toBeTruthy();
    expect(effect.getByText(copy('decisions.effect.unknown'))).toBeTruthy();
  });

  it('cannot confirm an option that needs a record before one is picked, and stores the record with the answer', async () => {
    const group = byKind('unmatchedReceipt');
    const first = group.questions[0].decisionId;
    const best = candidateRecords(books, first, 'assign_invoice')[0];
    expect(best).toBeTruthy();
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1 });
    fireEvent.click(await radio(/assign/i));
    const confirm = (await button(copy('decisions.confirm'))) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(saved(storage).decisions).toEqual({});
    fireEvent.click(await button(new RegExp(`${copy('decisions.pick.choose')}\\s+${best.recordId}`)));
    expect(((await button(copy('decisions.confirm'))) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(await button(copy('decisions.confirm')));
    await waitFor(() => expect(saved(storage).decisions[first]).toMatchObject({ option: 'assign_invoice', value: best.recordId }));
  });
});

describe('answering', () => {
  it('takes one answer for a whole batch through a confirm step, then opens the next group', async () => {
    const group = byKind('overpayment');
    const { container, storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1 });
    fireEvent.click(await button(confirmCount(group.count)));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(copy('decisions.modal.title', { count: group.count }))).toBeTruthy();
    expect(saved(storage).decisions).toEqual({}); // nothing yet
    fireEvent.click(dialog.getByRole('button', { name: copy('decisions.modal.cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(saved(storage).decisions).toEqual({});

    fireEvent.click(await button(confirmCount(group.count)));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: copy('decisions.modal.confirm', { count: group.count }) }));
    await waitFor(() => expect(Object.keys(saved(storage).decisions)).toHaveLength(group.count));
    const decisions = saved(storage).decisions;
    expect(new Set(Object.values(decisions).map((d) => d.option))).toEqual(new Set(['keep_as_credit']));
    expect(Object.values(decisions).every((d) => d.by === 'finance_lead' && d.groupId === group.id && d.at === '2026-11-26T10:00:00.000Z')).toBe(true);
    expect(where(container)).toBe(`decisions|${groups[group.rank]?.id}|`); // the group after it in the order
  });

  it('takes one answer for a whole classification group, whatever the engine suggested for each invoice', async () => {
    const group = byKind('uncertainClassification');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1 });
    fireEvent.click(await radio(/6825/));
    fireEvent.click(await button(confirmCount(group.count)));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: copy('decisions.modal.confirm', { count: group.count }) }));
    await waitFor(() => expect(Object.keys(saved(storage).decisions)).toHaveLength(group.count));
    expect(new Set(Object.values(saved(storage).decisions).map((d) => d.option))).toEqual(new Set(['6825']));
  });

  it('undoes a whole batch until sign-off', async () => {
    const group = byKind('overpayment');
    const { storage } = renderDecisions({ hash: groupHash(group.id), state: { decisions: answered(group.decisionIds, 'keep_as_credit') } });
    expect(await screen.findByText(copy('decisions.answered.progress', { done: group.count, total: group.count }))).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull(); // it is answered: nothing to choose
    fireEvent.click(await button(/^Undo/));
    await waitFor(() => expect(saved(storage).decisions).toEqual({}));
    expect(await radio(/keep/i)).toBeTruthy(); // open again, with its options
  });

  it('answers one invoice of a batch apart and changes it later', async () => {
    const group = byKind('uncertainClassification');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1 });
    const first = group.questions[0].decisionId;
    fireEvent.click(screen.getByRole('button', { name: copy('decisions.applies.show.invoices', { count: group.count }) }));
    const [apart] = screen.getAllByRole('button', { name: copy('decisions.apart') });
    fireEvent.click(apart);
    expect(await screen.findByText(copy('decisions.group.back'))).toBeTruthy();
    fireEvent.click(await radio(/6600/));
    fireEvent.click(await button(copy('decisions.confirm')));
    await waitFor(() => expect(Object.keys(saved(storage).decisions)).toEqual([first]));
    expect(saved(storage).decisions[first].option).toBe('6600');
    // Back in the batch, the answered invoice is shown with its answer and can be taken back.
    expect(await screen.findByRole('button', { name: copy('decisions.change') })).toBeTruthy();
  });

  it('answers a group of one straight away, with no confirm step, and opens the next group', async () => {
    const group = byKind('missingCountry');
    const { container, storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1 });
    expect((await button(copy('decisions.confirm'))).hasAttribute('disabled')).toBe(true); // no suggestion, so nothing is chosen
    fireEvent.click(await radio(/germany/i));
    fireEvent.click(await button(copy('decisions.confirm')));
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(saved(storage).decisions[group.decisionIds[0]]).toMatchObject({ option: 'DE', by: 'finance_lead', groupId: group.id }));
    expect(where(container)).toBe(`decisions|${groups[group.rank].id}|`);
  });

  it('goes through a group that cannot be answered at once one question at a time', async () => {
    const group = byKind('unexplainedRefund');
    const { container, storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1 });
    expect(document.body.textContent).toContain(copy('decisions.question.position', { n: 1, total: group.count }));
    fireEvent.click(await radio(/other/i));
    fireEvent.click(await button(copy('decisions.confirm')));
    await waitFor(() => expect(Object.keys(saved(storage).decisions)).toHaveLength(1));
    expect(document.body.textContent).toContain(copy('decisions.question.position', { n: 2, total: group.count }));
    expect(where(container)).toBe(`decisions|${group.id}|`); // still in this group
  });

  it('lets a finished group be reopened for a change, and shows the effect of what was answered', async () => {
    const group = byKind('possibleDuplicatePartner');
    renderDecisions({ hash: groupHash(group.id), state: { decisions: answered(group.decisionIds, 'keep_both') } });
    expect(await screen.findByText(copy('decisions.answered.progress', { done: 1, total: 1 }))).toBeTruthy();
    fireEvent.click(document.querySelector('.ds-decisions__done-toggle')!);
    expect(document.body.textContent).toContain(copy('effect.possibleDuplicatePartner.keepBoth'));
  });

  it('takes nothing back after sign-off', async () => {
    const group = byKind('overpayment');
    renderDecisions({ hash: groupHash(group.id), state: { decisions: answered(group.decisionIds, 'keep_as_credit'), signedOff: { by: 'finance_lead', at: '2026-11-26T12:00:00.000Z' } } });
    expect(await screen.findByText(copy('decisions.answered.progress', { done: group.count, total: group.count }))).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Undo/  })).toBeNull();
    expect(document.body.textContent).toContain(copy('decisions.signedOff'));
  });

  it('ends on a calm "all answered" with the way on, once everything is answered', async () => {
    const all = Object.assign({}, ...groups.map((g) => answered(g.decisionIds, g.suggestedOption ?? 'x')));
    const { container, storage } = renderDecisions({ state: { decisions: all } });
    expect(await screen.findByText(copy('decisions.done.title'))).toBeTruthy();
    fireEvent.click(await button(copy('decisions.done.next')));
    await waitFor(() => expect(saved(storage).completed).toContain(3));
    expect(where(container)).toBe('books||');
  });
});

describe('the decision record', () => {
  const record = (extra = {}) => renderDecisions({ role: 'tax_advisor', ...extra });

  it('replaces the inbox for a role that cannot decide, with no way to answer', async () => {
    const rounding = byKind('roundingDifference');
    record({ state: { decisions: answered(rounding.decisionIds, 'use_net_plus_vat') } });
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

  it('never shows bank or contact details to a role that may not see them, and shows them to the finance lead', async () => {
    const group = byKind('possibleDuplicatePartner');
    const partner = books.partnerById.get(books.decisionById.get(group.decisionIds[0])!.references[0].partner!)!;
    record({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    expect(document.body.textContent).not.toContain(partner.iban);
    expect(document.body.textContent).not.toContain(partner.email);
    cleanup();
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    fireEvent.click(screen.getByRole('button', { name: copy('decisions.evidence.title') }));
    // Masked until asked for (F12), even for the finance lead.
    expect(document.body.textContent).not.toContain(partner.iban);
    expect(document.body.textContent).not.toContain(partner.email);
    for (const toggle of screen.getAllByRole('button', { name: new RegExp(`^${copy('decisions.mask.show')} `) })) fireEvent.click(toggle);
    expect(document.body.textContent).toContain(partner.iban);
    expect(document.body.textContent).toContain(partner.email);
  });

  it('keeps a payment\'s details from a read-only role, and masks the IBAN for the finance lead', async () => {
    const group = byKind('unmatchedReceipt');
    const decision = books.decisionById.get(group.decisionIds[0])!;
    const transaction = books.transactionById.get(decision.references.find((r) => r.transaction)!.transaction!)!;
    // A read-only role never gets to the payment's details on this screen at all.
    record({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    expect(screen.queryByRole('button', { name: copy('decisions.evidence.title') })).toBeNull();
    expect(document.body.textContent).not.toContain(transaction.reference);
    cleanup();
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    fireEvent.click(screen.getByRole('button', { name: copy('decisions.evidence.title') }));
    expect(document.body.textContent).toContain(transaction.reference);
    expect(document.body.textContent).not.toContain(transaction.counterparty_iban);
  });
});

describe('answered questions you can read (Q14)', () => {
  it('shows a progress line and one row per answer that names its payment and its result, with a small Undo', async () => {
    const group = byKind('unmatchedReceipt');
    const done = group.decisionIds.slice(0, 3);
    const best = done.map((id) => candidateRecords(books, id, 'assign_invoice')[0]?.recordId);
    const decisions = Object.fromEntries(done.map((id, i) => [id, { option: 'assign_invoice', by: 'finance_lead', at: `2026-11-25T09:3${i}:00.000Z`, ...(best[i] ? { value: best[i] } : {}) }]));
    renderDecisions({ hash: groupHash(group.id), state: { decisions } });
    expect(await screen.findByText(copy('decisions.answered.progress', { done: 3, total: group.count }))).toBeTruthy();
    const rows = Array.from(document.querySelectorAll('.ds-decisions__done-row'));
    expect(rows).toHaveLength(3);
    done.forEach((id, i) => {
      const transaction = books.transactionById.get(books.decisionById.get(id)!.references.find((r) => r.transaction)!.transaction!)!;
      expect(rows[i].textContent).toContain(formatDate(transaction.booking_date, 'de-DE'));
      if (best[i]) expect(rows[i].textContent).toContain(best[i]);
      expect(rows[i].querySelector('.ds-decisions__done-toggle')!.textContent!.trim().startsWith('→')).toBe(false);
      expect(rows[i].textContent).not.toContain(transaction.booking_date);
      expect(within(rows[i] as HTMLElement).getByRole('button', { name: /^Undo/ })).toBeTruthy();
    });
    // No card per answer any more.
    expect(document.querySelector('.ds-decisions__answered')).toBeNull();
  });

  it('lists the open payments of a one-by-one group, with the current one marked, and its own payment first', async () => {
    const group = byKind('unmatchedReceipt');
    const decisions = answered(group.decisionIds.slice(0, 2), 'leave_open');
    renderDecisions({ hash: groupHash(group.id), state: { decisions } });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    expect(document.body.textContent).toContain(copy('decisions.open.payments', { count: group.count - 2 }));
    expect(document.body.textContent).not.toContain(copy('decisions.applies.payments', { count: group.count }));
    expect(document.body.textContent).toContain(copy('decisions.table.now'));
    const now = document.querySelector('.ds-decisions__now')!;
    const current = books.decisionById.get(group.questions.map((q) => q.decisionId).filter((id) => !(id in decisions))[0])!;
    const transaction = books.transactionById.get(current.references.find((r) => r.transaction)!.transaction!)!;
    expect(now.textContent).toContain(formatDate(transaction.booking_date, 'de-DE'));
  });

  it('keeps a batch answer as one row', async () => {
    const group = byKind('overpayment');
    renderDecisions({ hash: groupHash(group.id), state: { decisions: answered(group.decisionIds, 'keep_as_credit') } });
    await screen.findByText(copy('decisions.answered.progress', { done: group.count, total: group.count }));
    expect(document.querySelectorAll('.ds-decisions__done-row')).toHaveLength(1);
    expect(document.querySelector('.ds-decisions__done-row')!.textContent).toContain(copy('decisions.answered.batch.payments', { count: group.count, option: books.decisionById.get(group.decisionIds[0])!.options.find((o) => o.id === 'keep_as_credit')!.label }));
  });
});

describe('review fixes', () => {
  it('shows the real currency of the amounts the engine labelled in the wrong one, with the reason', async () => {
    const group = groups.find((g) => g.decisionIds.includes('D0109'))!;
    renderDecisions({ hash: groupHash(group.id) });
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
    renderDecisions({ load: empty });
    expect(await screen.findByText(copy('decisions.empty.title'))).toBeTruthy();
  });

  it('has every string it uses, for both customers and both kinds of role, on the list and on every group', async () => {
    for (const customer of ['nordlicht', 'example-saas']) {
      for (const role of ['finance_lead', 'tax_advisor']) {
        for (const hash of ['#/decisions', ...groups.map((g) => groupHash(g.id))]) {
          renderDecisions({ customer, role, hash });
          await screen.findByRole('heading', { level: 1 });
          const text = document.body.textContent!;
          expect(text.match(/\[[A-Za-z][\w.]*\]/g) ?? [], `${customer} ${role} ${hash}: missing strings`).toEqual([]);
          expect(text.match(/\{[\w.]+\}/g) ?? [], `${customer} ${role} ${hash}: unfilled placeholders`).toEqual([]);
          cleanup();
        }
      }
    }
  }, 60_000);
});
