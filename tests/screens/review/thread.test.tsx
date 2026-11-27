// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { groupDecisions } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
import { titleParams } from '../../../src/screens/decisions/model';
import { loadBooksOnce } from '../../app/helpers';
import { copy, groupHash, renderDecisions, saved, where } from '../decisions/helpers';

let books: Books;
let groups: DecisionGroup[];
beforeAll(async () => {
  books = await loadBooksOnce();
  groups = groupDecisions(books, resolvePriorityRules(loadProfile('nordlicht')));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const byKind = (kind: string) => groups.find((g) => g.kind === kind)!;
const titleOf = (g: DecisionGroup) => copy(g.titleKey, titleParams(books, g));
const button = (name: RegExp | string) => screen.findByRole('button', { name });
const click = async (name: RegExp | string) => fireEvent.click(await button(name));
/** Opens "Other answers" where the card has one (a suggestion is shown); otherwise the options are already there. */
const choose = async (name: RegExp | string) => {
  const more = screen.queryByRole('button', { name: copy('review.card.other') });
  if (more && more.getAttribute('aria-expanded') !== 'true') fireEvent.click(more);
  fireEvent.click(await button(name));
};
const answeredAt = (ids: string[], option: string) => Object.fromEntries(ids.map((id) => [id, { option, by: 'finance_lead', at: '2026-11-25T09:30:00.000Z' }]));

describe('the opening: the briefing', () => {
  it('starts with Do now, Next and Can wait with their counts, the money at risk, the minutes and the one coral button', async () => {
    renderDecisions();
    await screen.findByText(copy('review.briefing.lead', { count: 168 }));
    const rows = Array.from(document.querySelectorAll('.ds-review__briefing-row'));
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining(copy('urgency.label.doNow')),
      expect.stringContaining(copy('urgency.label.next')),
      expect.stringContaining(copy('urgency.label.canWait')),
    ]);
    // Every row counts questions and says how long they take; money is an Amount, never a typed figure.
    for (const row of rows) {
      expect(row.textContent).toMatch(/\d+ questions?/);
      expect(row.textContent).toMatch(/About \d+ minutes?/);
    }
    expect(document.querySelectorAll('.ds-briefing .ds-amount, .ds-review__briefing .ds-amount').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.ds-btn--cta')).toHaveLength(1);
    expect(screen.getByRole('button', { name: copy('decisions.focus.start', { category: copy('shell.tier.tax') }) })).toBeTruthy();
  });

  it('puts the thread in a live region, with a composer that answers a fixed set of questions', async () => {
    renderDecisions();
    const log = await screen.findByRole('log', { name: copy('review.thread.label') });
    expect(log.getAttribute('aria-live')).toBe('polite');
    expect(screen.getByRole('textbox', { name: copy('review.ask.label') })).toBeTruthy();
    for (const key of ['whyFirst', 'whySuggestion', 'changes', 'skip', 'left']) expect(screen.getByRole('button', { name: copy(`review.ask.${key}`) })).toBeTruthy();
  });

  it('opens a returning person with what is left, and the answers so far behind a toggle, with Undo', async () => {
    const group = byKind('roundingDifference');
    renderDecisions({ state: { decisions: answeredAt(group.decisionIds, 'use_net_plus_vat') } });
    await screen.findByText(copy('review.briefing.again', { count: 168 - group.count }));
    fireEvent.click(screen.getByRole('button', { name: copy('review.answered.fold', { count: group.count }) }));
    expect(screen.getByRole('button', { name: /^Undo/ })).toBeTruthy();
  });
});

/** The thread at a group, with every group before it answered, as it is when the thread reaches it. */
const reach = (group: DecisionGroup) =>
  renderDecisions({ hash: groupHash(group.id), state: { decisions: answeredAt(groups.filter((g) => g.rank < group.rank).flatMap((g) => g.decisionIds), 'x') } });

describe('one-go offers', () => {
  it('start with the most urgent question, never with an offer', async () => {
    renderDecisions();
    await click(/^Start with/);
    expect(await screen.findByRole('article', { name: titleOf(groups[0]) })).toBeTruthy();
    expect(screen.queryByText(copy('review.offers.lead', { count: 1 }))).toBeNull();
  });

  it('are made when the thread reaches a group where every question has the same suggested answer, with how many and where it comes from, and with no coral button', async () => {
    const group = byKind('overpayment');
    reach(group);
    const offer = await screen.findByRole('article', { name: titleOf(group) });
    expect(offer.textContent).toContain(copy('review.offer.count', { count: group.count }));
    expect(offer.textContent).toContain(copy('review.offer.source', { count: group.count }));
    expect(document.querySelectorAll('.ds-btn--cta')).toHaveLength(0);
  });

  it('are not made for a group the profile does not let be answered at once, or that waits on an open question', async () => {
    const unmatched = byKind('unmatchedReceipt');
    reach(unmatched);
    await screen.findByRole('article', { name: titleOf(unmatched) });
    expect(screen.queryByRole('button', { name: copy('review.offer.apart') })).toBeNull();
    cleanup();
    const overpayment = byKind('overpayment');
    renderDecisions({ hash: groupHash(overpayment.id) });
    await screen.findByRole('article', { name: titleOf(overpayment) });
    expect(screen.queryByRole('button', { name: copy('review.offer.apart') })).toBeNull();
  });

  it('batch the decisions when an offer is accepted, and show them as one readable row with Undo', async () => {
    const group = byKind('overpayment');
    const { storage } = reach(group);
    const offer = (await screen.findByRole('article', { name: titleOf(group) })) as HTMLElement;
    const before = Object.keys(saved(storage).decisions).length;
    fireEvent.click(within(offer).getByRole('button', { name: copy('review.offer.accept', { count: group.count }) }));
    await waitFor(() => expect(Object.keys(saved(storage).decisions)).toHaveLength(before + group.count));
    expect(Object.values(saved(storage).decisions).filter((d) => d.groupId === group.id).every((d) => d.option === 'keep_as_credit')).toBe(true);
    // Undo takes the whole batch back.
    fireEvent.click(screen.getAllByRole('button', { name: /^Undo/ })[0]);
    await waitFor(() => expect(Object.keys(saved(storage).decisions)).toHaveLength(before));
  });

  it('walk a group one by one when asked', async () => {
    const group = byKind('roundingDifference');
    const { storage } = reach(group);
    const offer = (await screen.findByRole('article', { name: titleOf(group) })) as HTMLElement;
    const before = Object.keys(saved(storage).decisions).length;
    fireEvent.click(within(offer).getByRole('button', { name: copy('review.offer.apart') }));
    await waitFor(() => expect(document.body.textContent).toContain(copy('review.offer.walk', { title: titleOf(group) })));
    expect(Object.keys(saved(storage).decisions)).toHaveLength(before);
  });
});

describe('one question at a time', () => {
  it('opens at the group a deep link names, with its question as a card: subject, suggestion with its source, effect and answer buttons', async () => {
    const group = byKind('missingCountry');
    renderDecisions({ hash: groupHash(group.id) });
    const card = (await screen.findByRole('article', { name: titleOf(group) })) as HTMLElement;
    expect(screen.queryByText(copy('review.briefing.lead', { count: 168 }))).toBeNull();
    expect(card.textContent).toContain(copy('urgency.label.doNow'));
    expect(card.textContent).toContain(copy('shell.tier.tax'));
    expect(card.textContent).toMatch(/starts with DE/);
    expect(card.textContent).toMatch(/Source:/);
    expect(within(card).getByRole('button', { name: /Germany/ })).toBeTruthy();
    expect(document.querySelectorAll('.ds-btn--cta')).toHaveLength(1);
  });

  it('answers with the suggestion, collapses the card to a readable row with Undo and asks the next question in urgency order', async () => {
    const group = byKind('missingCountry');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await click(/Germany/);
    await waitFor(() => expect(saved(storage).decisions[group.decisionIds[0]]).toMatchObject({ option: 'DE', groupId: group.id, by: 'finance_lead' }));
    // The next card is the next group in the order the domain gives.
    const next = groups[1];
    expect(await screen.findByRole('article', { name: titleOf(next) })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Undo/ })).toHaveLength(1);
    expect(document.querySelectorAll('.ds-btn--cta').length).toBeLessThanOrEqual(1);
  });

  it('puts the address on the group being asked, so a reload continues there', async () => {
    const group = byKind('missingCountry');
    const { container } = renderDecisions({ hash: groupHash(group.id) });
    await click(/Germany/);
    await screen.findByRole('article', { name: titleOf(groups[1]) });
    expect(where(container)).toBe(`decisions|${groups[1].id}|`);
    expect(window.location.hash).toBe(groupHash(groups[1].id));
  });

  it('takes an answer back with Undo and asks the question again', async () => {
    const group = byKind('missingCountry');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await click(/Germany/);
    await screen.findByRole('article', { name: titleOf(groups[1]) });
    fireEvent.click(screen.getByRole('button', { name: /^Undo/ }));
    await waitFor(() => expect(saved(storage).decisions).toEqual({}));
    const cards = await screen.findAllByRole('article', { name: titleOf(group) });
    expect(cards.length).toBeGreaterThan(0);
  });

  it('asks for what an answer needs typed, and stores it with the answer', async () => {
    const group = byKind('missingCountry');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await choose(/Another country/);
    const field = (await screen.findByLabelText(copy('guide.overlay.country.label'))) as HTMLInputElement;
    const confirm = screen.getByRole('button', { name: copy('guide.overlay.confirm') }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(field, { target: { value: 'nl' } });
    await waitFor(() => expect(confirm.disabled).toBe(false));
    expect(saved(storage).decisions).toEqual({});
    fireEvent.click(confirm);
    await waitFor(() => expect(saved(storage).decisions[group.decisionIds[0]]).toMatchObject({ option: 'other', value: 'NL' }));
  });

  it('leaves a question for later, goes on, and brings it back at the end', async () => {
    const group = byKind('missingCountry');
    renderDecisions({ hash: groupHash(group.id), state: { decisions: answeredAt(groups.flatMap((g) => g.decisionIds).filter((id) => id !== group.decisionIds[0]), 'x') } });
    await click(copy('review.card.skip'));
    await screen.findByText(copy('review.end.later', { count: 1 }));
    fireEvent.click(screen.getByRole('button', { name: copy('review.end.resume') }));
    expect(await screen.findAllByRole('article', { name: titleOf(group) })).toBeTruthy();
  });
});

describe('what needs more than a click', () => {
  it('cannot confirm a record before one is picked, and stores the pick with the answer', async () => {
    const group = byKind('unexplainedRefund');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await choose('Choose a credit note');
    const confirm = (await screen.findByRole('button', { name: copy('review.picker.confirm') })) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${copy('decisions.pick.choose')}`) })[0]);
    await waitFor(() => expect((screen.getByRole('button', { name: new RegExp(`^${copy('review.picker.confirm')}`) }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${copy('review.picker.confirm')}`) }));
    await waitFor(() => expect(saved(storage).decisions[group.decisionIds[0]]).toMatchObject({ option: 'pick_credit_note', value: expect.stringMatching(/./) }));
  });
});

describe('another answer shows its effect first', () => {
  it('shows what changes and waits for a confirm', async () => {
    const group = byKind('unexplainedRefund');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await choose('Book as other expense');
    await screen.findByText(copy('review.preview.lead', { option: 'Book as other expense', count: 1 }));
    expect(saved(storage).decisions).toEqual({});
    fireEvent.click(screen.getByRole('button', { name: copy('review.preview.confirm', { count: 1 }) }));
    await waitFor(() => expect(saved(storage).decisions[group.decisionIds[0]]).toMatchObject({ option: 'book_other' }));
  });
});
