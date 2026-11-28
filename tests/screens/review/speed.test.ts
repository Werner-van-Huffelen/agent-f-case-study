import { beforeAll, describe, expect, it } from 'vitest';
import { groupDecisions } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { createTranslator, loadProfile, resolvePriorityRules } from '../../../src/profile';
import { answerButtons, detailRows, offeredOptions, questionCard } from '../../../src/screens/review/agent/build';
import { answersDock, completionsFor } from '../../../src/screens/review/agent/dock';
import { emptyMemory, open } from '../../../src/screens/review/agent/agent';
import type { AgentContext } from '../../../src/screens/review/agent/types';
import { loadBooksOnce } from '../../app/helpers';

// Decision 160, review speed: the card says who sent a payment and what its reference says, says plainly when
// nothing fits, the picker labels each candidate's fit, a set's answers say "all N", and the engine's
// most-picked answer comes first.
let books: Books;
let groups: DecisionGroup[];
const profile = loadProfile('nordlicht');
const say = createTranslator(profile, { dev: false }).t;
beforeAll(async () => {
  books = await loadBooksOnce();
  groups = groupDecisions(books, resolvePriorityRules(profile));
});
const ctx = (extra: Partial<AgentContext> = {}): AgentContext => ({
  books, groups, rules: resolvePriorityRules(profile), decisions: {}, waiting: {}, canDecide: true, signedOff: false,
  canSeeContactDetails: true, company: 'Test GmbH', locale: 'de-DE', wordsLocale: 'en', now: new Date('2026-11-26T10:00:00Z'), say, ...extra,
});
const groupOfKind = (kind: string) => groups.find((g) => g.kind === kind)!;

describe('a payment nobody can match', () => {
  it('shows the sender, the reference, and why the books cannot answer it', () => {
    const id = groupOfKind('unmatchedReceipt').decisionIds[0];
    const rows = detailRows(ctx(), id);
    expect(rows.map((r) => r.label)).toEqual(expect.arrayContaining(['Sender', 'Reference']));
    expect(rows.find((r) => r.label === 'Sender')!.text).toMatch(/^(Not one of your customers|Probably |Could be )/);
    const card = questionCard(ctx(), { groupId: groupOfKind('unmatchedReceipt').id, decisionIds: [id] } as never) as unknown as { noSuggestion: string | null };
    expect(card.noSuggestion).toBe('No open invoice has this amount or this sender, so the books can’t tell which invoice it pays.'.replace('’', "'"));
  });

  it('keeps sender and reference from a role that may not see bank details', () => {
    const id = groupOfKind('unmatchedReceipt').decisionIds[0];
    expect(detailRows(ctx({ canSeeContactDetails: false }), id).map((r) => r.label)).not.toContain('Reference');
  });

  it('labels each candidate with its fit, and says first that none fits by amount or sender', () => {
    const group = groupOfKind('unmatchedReceipt');
    const r = open(ctx(), emptyMemory(group.id));
    const memory = { ...r.memory, live: { ...r.memory.live!, decisionIds: [group.decisionIds[0]], option: 'assign_invoice', stage: 'typing' } } as never;
    const result = completionsFor(ctx(), memory, '');
    expect(result.options.length).toBeGreaterThan(0);
    expect(result.options[0].detail).toMatch(/(same day|days? apart)$/);
    expect(result.hint).toBe('No open invoice has this amount or sender. These are the closest by date.');
  });
});

describe('answering a set', () => {
  it("puts the engine's most-picked account first", () => {
    const group = groups.find((g) => g.kind.startsWith('uncertainClassification') && g.decisionIds.length > 1)!;
    const counts = new Map<string, number>();
    for (const id of group.decisionIds) {
      const option = books.decisionById.get(id)!.suggested_option;
      if (option) counts.set(option, (counts.get(option) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    expect(offeredOptions(ctx(), { decisionIds: group.decisionIds })[0].id).toBe(top);
    expect(answerButtons(ctx(), { groupId: group.id, decisionIds: group.decisionIds }).length).toBeGreaterThan(1);
  });

  it('says on every answer of a set that it is for all of them', () => {
    const group = groups.find((g) => g.kind === 'roundingDifference')!;
    const r = open(ctx(), emptyMemory(group.id));
    const dock = answersDock(ctx(), r.memory);
    const buttons = (dock.find((c) => c.component === 'Suggestions') as unknown as { buttons: { label: string }[] }).buttons.map((b) => b.label);
    const live = r.memory.live!;
    if (live.decisionIds.length > 1) expect(buttons.filter((b) => b !== 'Skip for now' && b !== 'Answer each one by one').every((b) => b.endsWith(`· all ${live.decisionIds.length}`))).toBe(true);
    else expect(buttons.some((b) => /· all \d+$/.test(b))).toBe(false);
  });
});

describe('quick fixes (decision 169)', () => {
  it('shows each record number on the duplicate-company card', () => {
    const group = groups.find((g) => g.kind === 'possibleDuplicatePartner')!;
    const rows = detailRows(ctx(), group.decisionIds[0]);
    expect(rows.length).toBe(2);
    for (const row of rows) expect(row.text).toMatch(/^K\d{5} · /);
  });
});

describe('one rule for who sent a payment (decision 174)', () => {
  it('says exact, probably, several or none, and files a payment only when one company fits', async () => {
    const { senderMatch, likelyPartners } = await import('../../../src/domain/guide/candidates');
    const exact = books.partners[0];
    expect(senderMatch(books, exact.name).kind).toBe('exact');
    expect(senderMatch(books, 'Nobody Anywhere').kind).toBe('none');
    const kinds = new Set<string>();
    for (const t of books.bankTransactions.filter((b) => (b.decision_ids?.length ?? 0) > 0)) {
      const match = senderMatch(books, t.counterparty_name);
      kinds.add(match.kind);
      if (match.kind === 'several') {
        expect(match.names.length).toBeGreaterThan(1);
        expect(likelyPartners(books, t.counterparty_name)).toEqual([]);
      }
      if (match.kind === 'likely') expect(match.names).toHaveLength(1);
    }
    expect([...kinds].sort()).toEqual(['exact', 'likely', 'none', 'several']);
  });

  it('the card says the same as the match view', () => {
    const group = groupOfKind('unmatchedReceipt');
    const texts = group.decisionIds.map((id) => detailRows(ctx(), id).find((r) => r.label === 'Sender')?.text ?? '');
    expect(texts.some((t) => /^Could be .+ or .+, so it isn't filed under either$/.test(t))).toBe(true);
    expect(texts.some((t) => /^Probably .+: the bank leaves out the legal form$/.test(t))).toBe(true);
  });
});
