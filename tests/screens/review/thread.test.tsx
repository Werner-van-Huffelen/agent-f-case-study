// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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
/** The group's title, as an offer and the lists show it. */
const groupTitle = (g: DecisionGroup) => copy(g.titleKey, titleParams(books, g));
/** The question as the card asks it. */
const titleOf = (g: DecisionGroup) => copy(`review.question.${g.kind}`, titleParams(books, g));
const button = (name: RegExp | string) => screen.findByRole('button', { name });
const click = async (name: RegExp | string) => fireEvent.click(await button(name));
/** The answers above the chatbox, and the questions under it. */
const answers = async () => within(await screen.findByRole('group', { name: copy('review.dock.answers') }));
const chatbox = () => screen.getByRole('textbox', { name: copy('review.ask.label') }) as HTMLTextAreaElement;
const answer = async (name: RegExp | string) => fireEvent.click((await answers()).getByRole('button', { name }));
const type = (text: string) => fireEvent.change(chatbox(), { target: { value: text } });
const enter = () => fireEvent.keyDown(chatbox(), { key: 'Enter' });
const typeAndSend = (text: string) => {
  type(text);
  enter();
};
const answeredAt = (ids: string[], option: string) => Object.fromEntries(ids.map((id) => [id, { option, by: 'finance_lead', at: '2026-11-25T09:30:00.000Z' }]));

describe('the layout (decision 131)', () => {
  const css = readFileSync(resolve(__dirname, '../../../src/screens/review/review.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  /** Every declaration the stylesheet gives a selector, joined. */
  const rule = (selector: string) =>
    css
      .split('}')
      .filter((block) => block.split('{')[0].split(',').map((x) => x.trim()).includes(selector))
      .map((block) => block.split('{')[1])
      .join(' ');

  it('puts the briefing above the conversation at full width, not in an 80% turn, with no divider below it (decision 181)', async () => {
    renderDecisions();
    await screen.findByText(copy('review.briefing.lead', { count: 168 }));
    const briefing = document.querySelector('.ds-review__briefing')!;
    expect(briefing.closest('.ds-review__overview')).not.toBeNull();
    expect(briefing.closest('.ds-review__turn')).toBeNull();
    expect(briefing.closest('.ds-review__thread')).toBeNull();
    expect(document.querySelector('.ds-review__divider')).toBeNull();
    expect(rule('.ds-review__overview')).toContain('width: 100%');
    expect(rule('.ds-review__turn')).toContain('width: 80%');
  });

  it('pins the chatbox to the bottom of the page, after the thread, also when the thread is short', async () => {
    renderDecisions();
    await screen.findByText(copy('review.briefing.lead', { count: 168 }));
    const page = document.querySelector('.ds-review')!;
    const children = Array.from(page.children).map((c) => c.className);
    expect(children.indexOf('ds-review__composer')).toBe(children.length - 1);
    expect(page.querySelector('.ds-review__composer')!.querySelector('.ds-review__suggestions, [aria-label]')).not.toBeNull();
    expect(rule('.ds-review__composer')).toMatch(/position: sticky;\s*bottom: 0/);
    expect(rule('.ds-review__composer')).toContain('margin-top: auto');
    expect(rule('.ds-review')).toContain('min-height: calc(100dvh');
  });
});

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
    expect(screen.getByRole('button', { name: copy('review.start') })).toBeTruthy();
  });

  it('keeps the count it opened with, worded as the start, while the header counts what is left', async () => {
    const { storage } = renderDecisions();
    const lead = copy('review.briefing.lead', { count: 168 });
    await screen.findByText(lead);
    // The briefing says where the person started, so it can't read as a mismatch with the live count once answers come in.
    expect(lead).toMatch(/start/i);
    await click(copy('review.start'));
    await screen.findByRole('article', { name: titleOf(groups[0]) });
    fireEvent.click((await answers()).getAllByRole('button')[0]);
    await waitFor(() => expect(Object.keys(saved(storage).decisions).length).toBeGreaterThan(0));
    const left = 168 - Object.keys(saved(storage).decisions).length;
    await screen.findByText(new RegExp(`^You have ${left} questions in `));
    expect(screen.getByText(lead)).toBeTruthy();
  });

  it('puts the thread in a live region, with a composer that answers a fixed set of questions', async () => {
    renderDecisions();
    const log = await screen.findByRole('log', { name: copy('review.thread.label') });
    expect(log.getAttribute('aria-live')).toBe('polite');
    expect(screen.getByRole('textbox', { name: copy('review.ask.label') })).toBeTruthy();
    // The briefing has its own questions under the chatbox.
    const chips = within(await screen.findByRole('list', { name: copy('review.ask.chips') }));
    expect(chips.getAllByRole('button').map((b) => b.textContent)).toEqual([copy('review.ask.left'), copy('review.ask.whyFirst')]);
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
    await click(copy('review.start'));
    expect(await screen.findByRole('article', { name: titleOf(groups[0]) })).toBeTruthy();
    expect(screen.queryByText(copy('review.offers.lead', { count: 1 }))).toBeNull();
  });

  it('are made when the thread reaches a group where every question has the same suggested answer, with how many and where it comes from; their choices sit above the chatbox, with no coral button', async () => {
    const group = byKind('overpayment');
    reach(group);
    // Decision 186: the set asked as one question, with the tags every question has.
    const offer = await screen.findByRole('article', { name: copy('review.offer.question.overpayment', { count: group.count }) });
    expect(offer.textContent).toContain(copy('review.offer.suggested'));
    expect(offer.querySelector('.ds-badge')).not.toBeNull();
    expect(within(offer).queryAllByRole('button').filter((b) => /for all|one by one/.test(b.textContent ?? ''))).toHaveLength(0);
    const dock = await answers();
    expect(dock.getByRole('button', { name: copy('review.offer.accept.overpayment', { count: group.count }) })).toBeTruthy();
    expect(dock.getByRole('button', { name: copy('review.offer.apart') })).toBeTruthy();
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
    // No offer: the set is asked as a question card (which can still be walked one by one, decision 190).
    expect(screen.queryByRole('button', { name: copy('review.offer.accept.overpayment', { count: overpayment.count }) })).toBeNull();
    expect(document.querySelector('.ds-review__offer')).toBeNull();
  });

  it('batch the decisions when an offer is accepted, and show them as one readable row with Undo', async () => {
    const group = byKind('overpayment');
    const { storage } = reach(group);
    await screen.findByRole('article', { name: copy('review.offer.question.overpayment', { count: group.count }) });
    const before = Object.keys(saved(storage).decisions).length;
    await answer(copy('review.offer.accept.overpayment', { count: group.count }));
    await waitFor(() => expect(Object.keys(saved(storage).decisions)).toHaveLength(before + group.count));
    expect(Object.values(saved(storage).decisions).filter((d) => d.groupId === group.id).every((d) => d.option === 'keep_as_credit')).toBe(true);
    // What the person chose is said on the right.
    expect(document.querySelector('.ds-review__you')?.textContent).toContain(copy('review.offer.accept.overpayment', { count: group.count }));
    // Undo takes the whole batch back.
    fireEvent.click(screen.getAllByRole('button', { name: /^Undo/ })[0]);
    await waitFor(() => expect(Object.keys(saved(storage).decisions)).toHaveLength(before));
  });

  it('walk a group one by one when asked', async () => {
    const group = byKind('roundingDifference');
    const { storage } = reach(group);
    await screen.findByRole('article', { name: copy('review.offer.question.rounding_difference', { count: group.count }) });
    const before = Object.keys(saved(storage).decisions).length;
    await answer(copy('review.offer.apart'));
    await waitFor(() => expect(document.body.textContent).toContain(copy('review.offer.walk', { title: groupTitle(group) })));
    expect(Object.keys(saved(storage).decisions)).toHaveLength(before);
  });
});

describe('one question at a time', () => {
  it('opens at the group a deep link names, with its question as a card that holds only the context', async () => {
    const group = byKind('missingCountry');
    renderDecisions({ hash: groupHash(group.id) });
    const card = (await screen.findByRole('article', { name: titleOf(group) })) as HTMLElement;
    expect(screen.queryByText(copy('review.briefing.lead', { count: 168 }))).toBeNull();
    expect(card.textContent).toContain(copy('urgency.label.doNow'));
    expect(card.textContent).toContain(copy('shell.tier.tax'));
    // The question is a plain question; the suggestion and its source sit in one block with what we found.
    expect(within(card).getByRole('heading', { level: 3 }).textContent).toMatch(/^In which country is .+ based\?$/);
    const sand = card.querySelector('.ds-review__sand')!;
    expect(sand.textContent).toMatch(/starts with DE/);
    expect(sand.textContent).toMatch(/Source:/);
    expect(sand.textContent).toContain(copy('decisions.evidence.partner.country'));
    // No answer controls on the card: only the secondary "Show the records".
    expect(within(card).getAllByRole('button').map((b) => b.textContent)).toEqual([copy('review.card.records')]);
    for (const gone of ['review.ask.skip', 'decisions.effect.title', 'decisions.evidence.title']) expect(within(card).queryByText(copy(gone))).toBeNull();
    expect(within(card).queryByRole('button', { name: /Germany/ })).toBeNull();
  });

  it('puts the answers above the chatbox: the suggested one is the one coral button, the others are secondary, then Skip for now', async () => {
    const group = byKind('missingCountry');
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    const dock = await answers();
    const buttons = dock.getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Germany', 'Another country', expect.stringMatching(/^Contact /), copy('review.ask.skip')]);
    expect(buttons.map((b) => b.className.match(/ds-btn--(cta|secondary)/)?.[1])).toEqual(['cta', 'secondary', 'secondary', 'secondary']);
    expect(document.querySelectorAll('.ds-btn--cta')).toHaveLength(1);
    // The questions about this step sit under the chatbox.
    const chips = within(screen.getByRole('list', { name: copy('review.ask.chips') })).getAllByRole('button');
    expect(chips.map((b) => b.textContent)).toEqual(['whyFirst', 'whySuggestion', 'changes', 'left', 'records'].map((key) => copy(`review.ask.${key}`)));
    // The placeholder says what can be typed.
    expect(chatbox().placeholder).toBe(copy('review.placeholder.country'));
  });

  it('answers with the suggestion, says it on the right, replies with what changed and the answered row with Undo, and asks the next question in urgency order', async () => {
    const group = byKind('missingCountry');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await answer(/Germany/);
    await waitFor(() => expect(saved(storage).decisions[group.decisionIds[0]]).toMatchObject({ option: 'DE', groupId: group.id, by: 'finance_lead' }));
    expect(document.querySelector('.ds-review__you')?.textContent).toContain('Germany');
    // The next card is the next group in the order the domain gives.
    const next = groups[1];
    expect(await screen.findByRole('article', { name: titleOf(next) })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Undo/ })).toHaveLength(1);
    expect(document.body.textContent).toContain(copy('review.answered.lead'));
    expect(document.querySelectorAll('.ds-btn--cta').length).toBeLessThanOrEqual(1);
    // The focus moves to the new question's suggestion, or its first answer.
    const dock = await answers();
    await waitFor(() => expect(document.activeElement).toBe(dock.getAllByRole('button')[0]));
  });

  it('answers when the answer is typed: "Germany" is the same as the button', async () => {
    const group = byKind('missingCountry');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    typeAndSend('Germany');
    await waitFor(() => expect(saved(storage).decisions[group.decisionIds[0]]).toMatchObject({ option: 'DE', groupId: group.id }));
    expect(document.querySelector('.ds-review__you')?.textContent).toContain('Germany');
    expect(chatbox().value).toBe('');
  });

  it('treats anything else typed as a question to the agent: "why" asks, and stores nothing', async () => {
    const group = byKind('missingCountry');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    typeAndSend('why');
    await screen.findByText(/of 100/);
    expect(saved(storage).decisions).toEqual({});
    // The question is still there with its answers.
    expect((await answers()).getByRole('button', { name: /Germany/ })).toBeTruthy();
  });

  it('explains what the typed country changes, names it, and does not say it twice', async () => {
    const group = byKind('missingCountry');
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await answer(/Another country/);
    typeAndSend('Netherlands');
    await screen.findByText(/^If you answer/);
    const chip = () => within(screen.getByRole('list', { name: copy('review.ask.chips') })).getByRole('button', { name: copy('review.ask.changes') });
    fireEvent.click(chip());
    await screen.findByText(/intra-community supply/);
    expect(document.body.textContent).toContain('Their VAT id starts with DE, which doesn\'t fit Netherlands.');
    // The amounts in the sentences are amounts of the design system: they open their lineage.
    expect(document.querySelectorAll('.ds-review__explanation .ds-amount').length).toBeGreaterThan(2);
    fireEvent.click(chip());
    await screen.findByText(copy('review.reply.again'));
    expect(screen.getAllByText(/intra-community supply/)).toHaveLength(1);
  });

  it('answers the context questions under the chatbox, and they change with the task', async () => {
    const group = byKind('missingCountry');
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    const label = copy('review.ask.chips');
    const chipNames = () => within(screen.getByRole('list', { name: label })).getAllByRole('button').map((b) => b.textContent);
    const asking = chipNames();
    fireEvent.click(screen.getByRole('button', { name: copy('review.ask.whySuggestion') }));
    await waitFor(() => expect(screen.getAllByText(/starts with DE/)).toHaveLength(2));
    expect(document.querySelector('.ds-review__you')?.textContent).toContain(copy('review.ask.whySuggestion'));
    expect(chipNames()).toEqual(asking);
    // The records open from the card's button and from the chip.
    fireEvent.click(within(screen.getByRole('list', { name: label })).getByRole('button', { name: copy('review.ask.records') }));
    await screen.findByText(copy('review.reply.records.side'));
    fireEvent.click(within(document.querySelector('.ds-review__card') as HTMLElement).getByRole('button', { name: copy('review.card.records') }));
    await waitFor(() => expect(screen.getAllByText(copy('review.reply.records.side'))).toHaveLength(2));
    cleanup();
    // A VAT id has its own set; so has the end.
    const vat = byKind('malformedVatIdDomestic');
    renderDecisions({ hash: groupHash(vat.id) });
    await screen.findByRole('article', { name: titleOf(vat) });
    expect(chipNames()).toContain(copy('review.ask.format'));
    expect(chipNames()).not.toEqual(asking);
    fireEvent.click(screen.getByRole('button', { name: copy('review.ask.format') }));
    await screen.findByText(copy('review.reply.format'));
  });

  it('puts the address on the group being asked, so a reload continues there', async () => {
    const group = byKind('missingCountry');
    const { container } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await answer(/Germany/);
    await screen.findByRole('article', { name: titleOf(groups[1]) });
    expect(where(container)).toBe(`decisions|${groups[1].id}|`);
    expect(window.location.hash).toBe(groupHash(groups[1].id));
  });

  it('takes an answer back with Undo and asks the question again', async () => {
    const group = byKind('missingCountry');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await answer(/Germany/);
    await screen.findByRole('article', { name: titleOf(groups[1]) });
    fireEvent.click(screen.getByRole('button', { name: /^Undo/ }));
    await waitFor(() => expect(saved(storage).decisions).toEqual({}));
    const cards = await screen.findAllByRole('article', { name: titleOf(group) });
    expect(cards.length).toBeGreaterThan(0);
  });

  it('activates the chatbox for an answer that needs a typed value, suggests countries as you type, and stores the country after a confirm', async () => {
    const group = byKind('missingCountry');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await answer(/Another country/);
    await waitFor(() => expect(document.activeElement).toBe(chatbox()));
    expect(chatbox().placeholder).toBe(copy('review.typing.country'));
    type('nether');
    const list = await screen.findByRole('listbox', { name: copy('review.suggest.label') });
    expect(within(list).getAllByRole('option')[0].textContent).toContain('Netherlands');
    // Esc leaves the suggestions and keeps the focus in the chatbox.
    fireEvent.keyDown(chatbox(), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(chatbox());
    type('neth');
    fireEvent.click(within(await screen.findByRole('listbox')).getAllByRole('option')[0]);
    // Choosing it shows what changes, and waits for the confirm.
    await screen.findByText(copy('review.preview.leadValue', { value: 'Netherlands' }));
    expect(saved(storage).decisions).toEqual({});
    fireEvent.click(await button(copy('review.preview.confirm', { count: 1 })));
    await waitFor(() => expect(saved(storage).decisions[group.decisionIds[0]]).toMatchObject({ option: 'other', value: 'NL' }));
  });

  it('leaves a question for later, goes on, and brings it back at the end', async () => {
    const group = byKind('missingCountry');
    renderDecisions({ hash: groupHash(group.id), state: { decisions: answeredAt(groups.flatMap((g) => g.decisionIds).filter((id) => id !== group.decisionIds[0]), 'x') } });
    await screen.findByRole('article', { name: titleOf(group) });
    await answer(copy('review.ask.skip'));
    await screen.findByText(copy('review.end.later', { count: 1 }));
    expect(screen.getByRole('button', { name: copy('review.end.handover') })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: copy('review.end.resume') }));
    expect(await screen.findAllByRole('article', { name: titleOf(group) })).toBeTruthy();
  });
});

describe('what needs more than a click', () => {
  it('asks for a record in the chatbox, suggests the candidates, cannot confirm without one, and stores the pick with the answer', async () => {
    const group = byKind('unexplainedRefund');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await answer('Choose a credit note');
    await waitFor(() => expect(document.activeElement).toBe(chatbox()));
    expect(chatbox().placeholder).toBe(copy('review.typing.credit_note'));
    // The best fits are listed before anything is typed; what is typed that is none of them is not an answer.
    const options = within(await screen.findByRole('listbox')).getAllByRole('option');
    expect(options.length).toBeGreaterThan(0);
    typeAndSend('not-a-credit-note');
    await screen.findByText(copy('review.reply.notRecord', { text: 'not-a-credit-note' }));
    expect(saved(storage).decisions).toEqual({});
    fireEvent.click(within(await screen.findByRole('listbox')).getAllByRole('option')[0]);
    await screen.findByText(/^If you answer “/);
    fireEvent.click(await button(copy('review.preview.confirm', { count: 1 })));
    await waitFor(() => expect(saved(storage).decisions[group.decisionIds[0]]).toMatchObject({ option: 'pick_credit_note', value: expect.stringMatching(/./) }));
  });
});

describe('another answer shows its effect first', () => {
  it('shows what changes and waits for a confirm', async () => {
    const group = byKind('unexplainedRefund');
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await answer('Book as other expense');
    await screen.findByText(copy('review.preview.lead', { option: 'Book as other expense', count: 1 }));
    expect(saved(storage).decisions).toEqual({});
    fireEvent.click(screen.getByRole('button', { name: copy('review.preview.confirm', { count: 1 }) }));
    await waitFor(() => expect(saved(storage).decisions[group.decisionIds[0]]).toMatchObject({ option: 'book_other' }));
  });
});

describe('contact the customer where the engine has no such option', () => {
  it('is offered on the country question, sends the simulated e-mail, marks the question as waiting with no decision, and can be withdrawn', async () => {
    const group = byKind('missingCountry');
    const id = group.decisionIds[0];
    const partner = books.partnerById.get(books.decisionById.get(id)!.references.find((r) => r.partner)!.partner!)!;
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    await answer(copy('review.answer.contact', { partner: partner.name }));
    await screen.findByLabelText(copy('guide.overlay.mail.subject'));
    fireEvent.click(screen.getByRole('button', { name: copy('guide.overlay.mail.send') }));
    await waitFor(() => expect(saved(storage).waiting[id]).toMatchObject({ groupId: group.id }));
    expect(saved(storage).decisions[id]).toBeUndefined();
    // Nothing goes over the network: icons read their inline data: URLs, which never leave the page.
    expect(fetchSpy.mock.calls.filter((c) => !String(c[0]).startsWith('data:'))).toEqual([]);
    // The finance lead who sent it sees the address in the waiting row (decision 170), and Withdraw puts the question back.
    expect(document.querySelector('.ds-review__waiting')?.textContent).toContain(partner.email);
    fireEvent.click(await screen.findByRole('button', { name: copy('decisions.waiting.withdraw') }));
    await waitFor(() => expect(saved(storage).waiting[id]).toBeUndefined());
    expect(saved(storage).decisions).toEqual({});
    vi.unstubAllGlobals();
  });
});
