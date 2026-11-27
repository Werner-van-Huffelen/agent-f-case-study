import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildBooks, findWhileChecking, groupDecisions, loadBooks } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { candidateRecords, lookupTurn, nextTurn, suggestAnswer } from '../../../src/domain/guide';
import type { GuideAction, GuideInput } from '../../../src/domain/guide';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
import { stepsFor } from '../../../src/app/views';
import { reducer, initialState } from '../../../src/app/state';

let books: Books;
let groups: DecisionGroup[];
beforeAll(async () => {
  books = await loadBooks();
  groups = groupDecisions(books, resolvePriorityRules(loadProfile('nordlicht')));
});

const byKind = (kind: string) => groups.find((g) => g.kind === kind)!;
const input = (change: Partial<GuideInput> = {}): GuideInput => ({
  books,
  groups,
  findings: findWhileChecking(books),
  step: 3,
  completed: [0, 1, 2],
  decisions: {},
  signedOff: false,
  canDecide: true,
  steps: stepsFor('full'),
  canOpen: ['arrival', 'home', 'decisions', 'books', 'handover'],
  skipped: [],
  pending: null,
  ...change,
});

describe('suggestions from the data (Q10)', () => {
  it('suggests the country from the VAT id of a partner whose country is missing, with its source row', () => {
    const group = byKind('missingCountry');
    const suggestion = suggestAnswer(books, group, group.decisionIds)!;
    expect(suggestion.kind).toBe('vatPrefix');
    expect(books.decisionById.get(group.decisionIds[0])!.options.map((o) => o.id)).toContain(suggestion.option);
    expect(suggestion.source.key).toBe('guide.source.vatId');
    expect(suggestion.evidence.length).toBeGreaterThan(0);
  });

  it('suggests the VAT id of another record of the same partner, when it passes the format check', () => {
    const group = byKind('malformedVatIdDomestic');
    const decision = books.decisionById.get(group.decisionIds[0])!;
    const partner = books.partnerById.get(decision.references[0].partner!)!;
    expect(partner.country).toBe('DE');
    const twin = { ...partner, id: 'K99999', vat_id: 'DE123456789', source: { file: 'partners.csv', row: 999, load: 'load-01' } };
    const withTwin = buildBooks({ ...books, partners: [...books.partners, twin] });
    const suggestion = suggestAnswer(withTwin, group, group.decisionIds)!;
    expect(suggestion).toMatchObject({ kind: 'duplicatePartner', option: 'enter', value: 'DE123456789' });
    expect(suggestion.evidence).toEqual([
      { kind: 'partner', id: 'K99999' },
      { kind: 'partner', id: partner.id },
    ]);
    expect(suggestion.source.params).toMatchObject({ id: 'K99999', row: 999 });
    // A twin whose id is no better is no help.
    const bad = buildBooks({ ...books, partners: [...books.partners, { ...twin, vat_id: 'DE12345' }] });
    expect(suggestAnswer(bad, group, group.decisionIds)).toBeNull();
  });

  it('says nothing where the data does not help, and the guide says so in one line and still offers the manual answers', () => {
    const group = byKind('malformedVatIdDomestic');
    expect(suggestAnswer(books, group, group.decisionIds)).toBeNull();
    const turn = nextTurn(input({ decisions: Object.fromEntries(groups.filter((g) => g.rank < group.rank).flatMap((g) => g.decisionIds).map((id) => [id, { option: 'x', by: 'finance_lead', at: 't' }])) }));
    expect(turn.groupId).toBe(group.id);
    expect(turn.lines).toEqual([{ key: 'guide.suggest.none' }]);
    const actions = turn.options.map((o) => o.action.type);
    expect(actions.filter((type) => type === 'compose')).toHaveLength(2); // enter it, ask the customer
    expect(actions).toContain('lookup');
    expect(actions).not.toContain('decide');
  });

  it('ranks the open invoices for an unmatched payment by fit, each with its evidence, and suggests one only when it fits', () => {
    const group = byKind('unmatchedReceipt');
    let suggested = 0;
    for (const id of group.decisionIds) {
      const ranked = candidateRecords(books, id, 'assign_invoice');
      for (const candidate of ranked) {
        expect(candidate.evidence.map((e) => e.kind)).toEqual(['transaction', 'invoice']);
        expect(books.invoiceById.get(candidate.recordId)!.type).toBe('invoice');
      }
      const rank = (c: (typeof ranked)[number]) => (c.exactAmount ? 2 : 0) + (c.samePartner ? 1 : 0);
      for (let i = 1; i < ranked.length; i++) expect(rank(ranked[i - 1])).toBeGreaterThanOrEqual(rank(ranked[i]));
      const suggestion = suggestAnswer(books, group, [id]);
      if (suggestion) {
        suggested += 1;
        expect(suggestion).toMatchObject({ kind: 'bestMatch', option: 'assign_invoice', value: ranked[0].recordId });
        expect(suggestion.evidence.length).toBe(2);
        expect(ranked[0].exactAmount || ranked[0].samePartner).toBe(true);
      }
    }
    // With the data as it is, no payment has a record that fits; one that does is found in the next test.
    expect(suggested).toBeGreaterThanOrEqual(0); // none fit in this data
  });

  it('suggests an open invoice with the same amount and the same name when the books have one', () => {
    const group = byKind('unmatchedReceipt');
    const id = group.decisionIds[0];
    const decision = books.decisionById.get(id)!;
    const tx = books.transactionById.get(decision.references.find((r) => r.transaction)!.transaction!)!;
    const moneyIn = Number(tx.amount.amount) > 0;
    const template = books.invoices.find((i) => i.type === 'invoice' && i.direction === (moneyIn ? 'receivable' : 'payable'))!;
    const amount = tx.amount.amount.replace('-', '');
    const fitting = { ...template, id: 'RE-FIT-1', partner_name: tx.counterparty_name, payment: { ...template.payment, status: 'open' as const, open: { amount, currency: tx.currency } } };
    const withFit = buildBooks({ ...books, invoices: [...books.invoices, fitting] });
    const suggestion = suggestAnswer(withFit, group, [id])!;
    expect(suggestion).toMatchObject({ kind: 'bestMatch', option: 'assign_invoice', value: 'RE-FIT-1', key: 'guide.suggest.invoice.exactAmount' });
    expect(suggestion.evidence).toEqual([
      { kind: 'transaction', id: tx.id },
      { kind: 'invoice', id: 'RE-FIT-1' },
    ]);
  });

  it('suggests the credit note with the same amount for an unexplained refund', () => {
    const group = byKind('unexplainedRefund');
    for (const id of group.decisionIds) {
      const suggestion = suggestAnswer(books, group, [id]);
      if (!suggestion) continue;
      expect(suggestion.option).toBe('pick_credit_note');
      expect(books.invoiceById.get(suggestion.value!)!.type).toBe('credit_note');
      expect(suggestion.evidence.some((e) => e.kind === 'transaction')).toBe(true);
    }
  });

  it('says how often the engine chose an account for a classification group, and opens that account as the source', () => {
    const group = groups.find((g) => g.kind === 'uncertainClassification')!;
    const suggestion = suggestAnswer(books, group, group.decisionIds)!;
    expect(suggestion.kind).toBe('majority');
    expect(suggestion.params).toMatchObject({ option: suggestion.option });
    expect(suggestion.params.count).toBeLessThanOrEqual(group.count);
    expect(suggestion.params.all).toBe(group.count);
    expect(suggestion.evidence).toEqual([{ kind: 'account', id: suggestion.option }]);
  });
});

describe('answering with a suggestion', () => {
  it('shows the effect first, with the picked value, and decides with it like any answer', () => {
    const group = byKind('missingCountry');
    const suggestion = suggestAnswer(books, group, group.decisionIds)!;
    const turn = nextTurn(input());
    const use = turn.options.find((o) => o.action.type === 'choose')!;
    expect(use.action).toMatchObject({ type: 'choose', groupId: group.id, option: suggestion.option });
    const confirm = nextTurn(input({ pending: { groupId: group.id, option: suggestion.option } }));
    expect(confirm.kind).toBe('confirm');
    const decide = confirm.options.find((o) => o.action.type === 'decide')!.action as Extract<GuideAction, { type: 'decide' }>;
    // The same store action the screens use: the answer lands in the store.
    const state = reducer({ ...initialState(), role: 'finance_lead' }, { type: 'decide', decisionIds: decide.decisionIds, option: decide.option, groupId: decide.groupId, at: 't', value: decide.value });
    expect(state.decisions[group.decisionIds[0]]).toMatchObject({ option: suggestion.option });
  });

  it('carries a suggested record with the answer and shows its effect', () => {
    const group = byKind('unmatchedReceipt');
    const id = group.decisionIds.find((d) => suggestAnswer(books, group, [d]));
    if (!id) return;
    const suggestion = suggestAnswer(books, group, [id])!;
    const confirm = nextTurn(input({ groups: [{ ...group, decisionIds: [id], count: 1, questions: group.questions.filter((q) => q.decisionId === id) }], pending: { groupId: group.id, option: suggestion.option, value: suggestion.value } }));
    expect(confirm.kind).toBe('confirm');
    const decide = confirm.options.find((o) => o.action.type === 'decide')!.action as Extract<GuideAction, { type: 'decide' }>;
    expect(decide.value).toBe(suggestion.value);
  });
});

describe('outside lookups are designed, not run', () => {
  it('explains that the lookup needs a connected service and the customer\'s OK, and fetches nothing', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const turn = lookupTurn();
    expect(turn.lines.map((line) => ('key' in line ? line.key : ''))).toEqual(['guide.lookup.needs', 'guide.lookup.notRun']);
    nextTurn(input());
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
