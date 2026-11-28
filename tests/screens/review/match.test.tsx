// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppDataProvider } from '../../../src/app/AppData';
import { AppStateProvider } from '../../../src/app/AppState';
import { NavigationProvider } from '../../../src/app/Navigation';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { groupDecisions, likelyPartners, looseName } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { ProfileProvider, createTranslator, loadProfile, resolvePriorityRules } from '../../../src/profile';
import { commandsOf, emptyMemory, open, respond } from '../../../src/screens/review/agent/agent';
import type { A2uiComponent, A2uiMessage, AgentAction, AgentContext, Memory } from '../../../src/screens/review/agent/types';
import { MatchView } from '../../../src/screens/review/MatchView';
import { loadBooksOnce, savedAs } from '../../app/helpers';

// Decisions 165 and 166: the payments the engine couldn't place, matched side by side inside the conversation,
// payments in first, then refunds; and an answer for a whole set that becomes a rule for similar sets.
const NORDLICHT = 'nordlicht';
const profile = loadProfile(NORDLICHT);
const say = createTranslator(profile, { dev: false }).t;
let books: Books;
let groups: DecisionGroup[];
beforeAll(async () => {
  books = await loadBooksOnce();
  groups = groupDecisions(books, resolvePriorityRules(profile));
});
afterEach(cleanup);

const ctx = (extra: Partial<AgentContext> = {}): AgentContext => ({
  books, groups, rules: resolvePriorityRules(profile), decisions: {}, waiting: {}, canDecide: true, signedOff: false,
  canSeeContactDetails: true, company: 'Test GmbH', locale: 'de-DE', wordsLocale: 'en', now: new Date('2026-11-26T10:00:00Z'), say, ...extra,
});
const act = (name: string, context: Record<string, unknown> = {}): AgentAction => ({ name, surfaceId: 'x', sourceComponentId: 'x', context });
const components = (messages: A2uiMessage[]): A2uiComponent[] => messages.flatMap((m) => ('updateComponents' in m ? m.updateComponents.components : []));
const find = (messages: A2uiMessage[], name: string) => components(messages).filter((c) => c.component === name);
const idsOf = (type: string) => groups.filter((g) => g.decisionType === type).flatMap((g) => g.decisionIds);

describe('loose names', () => {
  it('drops legal forms, case and punctuation', () => {
    expect(looseName('Muster Werke GmbH')).toBe(looseName('MUSTER-WERKE'));
    expect(looseName('Muster Bau e.K.')).toBe('musterbau');
  });

  it('finds a partner from a bank counterparty that names them loosely', () => {
    const partner = books.partners[0];
    expect(likelyPartners(books, partner.name.toUpperCase())).toContain(partner.id);
    expect(likelyPartners(books, 'zz')).toEqual([]);
  });
});

describe('matching in the conversation', () => {
  // The questions before the payments are left for later, so the queue reaches them.
  const before = () => groups.filter((g) => g.rank < groups.find((x) => x.decisionType === 'unexplained_refund')!.rank).flatMap((g) => g.decisionIds);

  it('matches payments in first, then refunds, then carries on with the rest', () => {
    const c = ctx();
    let memory: Memory = { ...open(c, emptyMemory()).memory, skipped: before() };
    let reply = respond(c, memory, act('start'));
    expect(find(reply.messages, 'Matching')[0]).toMatchObject({ kind: 'receipts' });
    memory = reply.memory;
    reply = respond(c, memory, act('matchDone', { kind: 'receipts' }));
    expect(find(reply.messages, 'Matching')[0]).toMatchObject({ kind: 'refunds' });
    // What wasn't placed waits for later, so it isn't asked again one by one.
    expect(reply.memory.skipped).toEqual(expect.arrayContaining(idsOf('unmatched_receipt')));
    reply = respond(c, reply.memory, act('matchDone', { kind: 'refunds' }));
    expect(find(reply.messages, 'Matching')).toHaveLength(0);
    expect(reply.memory.skipped).toEqual(expect.arrayContaining(idsOf('unexplained_refund')));
  });

  it('asks a refund on its own when the conversation is opened at it', () => {
    const refunds = groups.find((g) => g.decisionType === 'unexplained_refund')!;
    const c = ctx();
    const reply = respond(c, open(c, emptyMemory(refunds.id)).memory, act('start'));
    expect(find(reply.messages, 'Matching')).toHaveLength(0);
    expect(find(reply.messages, 'QuestionCard')).toHaveLength(1);
  });
});

describe('an answer for a whole set becomes a rule', () => {
  const classification = () => groups.filter((g) => g.decisionType === 'uncertain_classification');

  it('offers to remember it, saves the rule, and says so at the next similar set', () => {
    const [first, second] = classification();
    const c0 = ctx();
    const asked = respond(c0, open(c0, emptyMemory(first.id)).memory, act('start'));
    expect(asked.memory.live?.batch).toBe(true);
    // The whole set answered with one account.
    const option = books.decisionById.get(first.decisionIds[0])!.options[1].id;
    const c1 = ctx({ decisions: Object.fromEntries(first.decisionIds.map((id) => [id, { option, by: 'finance_lead', at: '2026-11-26T10:00:00Z' }])) });
    const done = respond(c1, asked.memory, act('confirm', { option }));
    const card = find(done.messages, 'LearnRule')[0];
    expect(card.rule).toContain(String(first.params.description));
    expect(done.memory.phase).toBe('learn');
    expect(commandsOf(c1, done.memory, act('learnYes'))).toEqual([{ type: 'saveRule', rule: expect.objectContaining({ kind: 'classification', description: first.params.description, option }) }]);
    // Everything else set aside, so the next question is the next similar set.
    const others = groups.filter((g) => g.id !== first.id && g.id !== second.id).flatMap((g) => g.decisionIds);
    const next = respond(c1, { ...done.memory, skipped: others }, act('learnYes'));
    expect(next.memory.rules).toHaveLength(1);
    // The next set is a similar one: the agent says the same approach fits.
    expect(next.memory.live?.groupId).toBe(second.id);
    const lead = components(next.messages).find((x) => x.component === 'Text' && typeof x.text === 'string' && x.text.startsWith('Like "'));
    expect(lead?.text).toContain(String(first.params.description));
  });

  it('asks each time when the person says so, without a rule', () => {
    const [first] = classification();
    const c0 = ctx();
    const asked = respond(c0, open(c0, emptyMemory(first.id)).memory, act('start'));
    const option = books.decisionById.get(first.decisionIds[0])!.options[0].id;
    const c1 = ctx({ decisions: Object.fromEntries(first.decisionIds.map((id) => [id, { option, by: 'finance_lead', at: '2026-11-26T10:00:00Z' }])) });
    const done = respond(c1, asked.memory, act('confirm', { option }));
    const next = respond(c1, done.memory, act('learnNo'));
    expect(next.memory.rules).toHaveLength(0);
    expect(commandsOf(c1, done.memory, act('learnNo'))).toEqual([]);
  });
});

describe('the matching card', () => {
  const show = (kind: 'receipts' | 'refunds') => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2] });
    let closed = 0;
    render(
      <ProfileProvider search="" defaultCustomer={NORDLICHT}>
        <AppStateProvider storage={storage}>
          <NavigationProvider defaultView="decisions">
            <AppDataProvider load={loadBooksOnce}>
              <MatchView kind={kind} embedded onClose={() => (closed += 1)} />
            </AppDataProvider>
          </NavigationProvider>
        </AppStateProvider>
      </ProfileProvider>,
    );
    return { storage, closed: () => closed };
  };
  const savedOf = (storage: ReturnType<typeof savedAs>): AppState => JSON.parse(storage.data[storageKey(NORDLICHT)]);
  const card = async (name: string) => within(await screen.findByRole('region', { name }));

  it('records a match with the invoice as its value, moves on, and undoes it', async () => {
    const { storage } = show('receipts');
    const view = await card('Payments in');
    const first = view.getAllByRole('option')[0];
    expect(first.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(view.getAllByRole('button', { name: /^Match with / })[0]);
    await waitFor(() => expect(Object.values(savedOf(storage).decisions).filter((d) => d.option === 'assign_invoice')).toHaveLength(1));
    const record = Object.values(savedOf(storage).decisions)[0];
    expect(record.value).toMatch(/^RE-/);
    expect(within(first).getByText(`Matched to ${record.value}`)).toBeTruthy();
    expect(view.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');
    expect(view.queryByRole('button', { name: `Match with ${record.value}` })).toBeNull();
    fireEvent.click(first);
    fireEvent.click(view.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(Object.keys(savedOf(storage).decisions)).toHaveLength(0));
  });

  it('leaves the rest open in one go, after a confirmation, then continues the review', async () => {
    const { storage, closed } = show('receipts');
    const view = await card('Payments in');
    fireEvent.click(view.getByRole('button', { name: 'Leave the other 25 open' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Leave 25 payments open?' })).getByRole('button', { name: 'Leave 25 open' }));
    await waitFor(() => expect(Object.values(savedOf(storage).decisions).filter((d) => d.option === 'leave_open')).toHaveLength(25));
    fireEvent.click(view.getByRole('button', { name: 'Continue the review' }));
    expect(closed()).toBe(1);
  });

  it('matches refunds to credit notes, without a bulk answer', async () => {
    show('refunds');
    const view = await card('Refunds');
    expect(view.getByText('Refund out')).toBeTruthy();
    expect(view.queryByRole('button', { name: /^Leave the other/ })).toBeNull();
    expect(view.getByRole('button', { name: 'Continue, leave the rest for later' })).toBeTruthy();
  });

  it("separates the customer's own records from the closest amounts of others", async () => {
    show('refunds');
    const view = await card('Refunds');
    expect(view.getByRole('region', { name: 'Closest amounts' })).toBeTruthy();
  });

  it('searches every open invoice by number', async () => {
    const target = books.invoices.find((i) => i.direction === 'receivable' && i.type === 'invoice' && Number(i.payment.open.amount) > 0)!;
    show('receipts');
    const view = await card('Payments in');
    fireEvent.change(view.getByRole('textbox', { name: 'Search by number or name' }), { target: { value: target.id } });
    expect(view.getByRole('button', { name: `Match with ${target.id}` })).toBeTruthy();
  });
});

describe('legal forms (decision 170)', () => {
  it('never joins two names with different legal forms', async () => {
    const { legalForm } = await import('../../../src/domain/guide/candidates');
    expect(legalForm('Muster Technik GmbH & Co. KG')).toBe('gmbh-co-kg');
    expect(legalForm('Muster Technik e.K.')).toBe('ek');
    expect(legalForm('Muster Werke')).toBeNull();
    const ek = books.partners.find((p) => legalForm(p.name) === 'ek');
    if (ek) {
      const base = ek.name.replace(/\s*e\.\s?K\.?$/i, '');
      expect(likelyPartners(books, `${base} GmbH & Co. KG`)).not.toContain(ek.id);
      // Without a legal form the name is filed only when one company fits (decision 174).
      const { senderMatch } = await import('../../../src/domain/guide/candidates');
      const match = senderMatch(books, base);
      expect(match.partnerIds).toContain(ek.id);
      expect(likelyPartners(books, base)).toEqual(match.kind === 'several' ? [] : match.partnerIds);
    }
  });
});

describe('the recommended match (decision 171)', () => {
  it('is only the likely customer\'s record within 3% of the payment, with the reason', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2] });
    render(
      <ProfileProvider search="" defaultCustomer={NORDLICHT}>
        <AppStateProvider storage={storage}>
          <NavigationProvider defaultView="decisions">
            <AppDataProvider load={loadBooksOnce}>
              <MatchView kind="receipts" embedded onClose={() => undefined} />
            </AppDataProvider>
          </NavigationProvider>
        </AppStateProvider>
      </ProfileProvider>,
    );
    const view = within(await screen.findByRole('region', { name: 'Payments in' }));
    let recommended = 0;
    for (const option of view.getAllByRole('option')) {
      fireEvent.click(option);
      const tags = view.queryAllByText('Recommended');
      if (tags.length > 0) {
        recommended += 1;
        expect(tags).toHaveLength(1);
        expect(view.getByText(/^Same customer; the payment is \d+% (less|more)/)).toBeTruthy();
      }
    }
    // The one payment within 3% of an invoice comes from a sender that fits two different companies, so since
    // decision 174 nothing is recommended: it sits under "Could be several customers" instead.
    expect(recommended).toBe(0);
    expect(view.getByText('Could be several customers')).toBeTruthy();
  });
});
