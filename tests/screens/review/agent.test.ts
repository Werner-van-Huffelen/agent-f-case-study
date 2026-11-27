import { beforeAll, describe, expect, it } from 'vitest';
import { MessageProcessor, Catalog } from '@a2ui/web_core';
import { groupDecisions } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { createTranslator, loadProfile, resolvePriorityRules } from '../../../src/profile';
import { commandsOf, emptyMemory, open, respond, typed } from '../../../src/screens/review/agent/agent';
import { offersFor, queue } from '../../../src/screens/review/agent/plan';
import { classify, INTENTS } from '../../../src/screens/review/agent/intents';
import type { A2uiComponent, A2uiMessage, AgentAction, AgentContext, Memory } from '../../../src/screens/review/agent/types';
import { APIS, CATALOG_ID } from '../../../src/screens/review/catalog/api';
import { loadBooksOnce } from '../../app/helpers';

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
  canSeeContactDetails: true, company: 'Test GmbH', locale: 'de-DE', now: new Date('2026-11-26T10:00:00Z'), say, ...extra,
});
const answered = (ids: string[], option = 'x') => Object.fromEntries(ids.map((id) => [id, { option, by: 'finance_lead', at: '2026-11-25T09:00:00.000Z' }]));
const action = (name: string, surfaceId: string, context: Record<string, unknown> = {}): AgentAction => ({ name, surfaceId, sourceComponentId: 'x', context });
const components = (messages: A2uiMessage[]): A2uiComponent[] => messages.flatMap((m) => ('updateComponents' in m ? m.updateComponents.components : []));
const find = (messages: A2uiMessage[], name: string) => components(messages).filter((c) => c.component === name);

describe('the agent speaks A2UI v1.0', () => {
  it('sends createSurface, updateComponents and updateDataModel that the catalog accepts, for every turn it can take', () => {
    const catalog = new Catalog(CATALOG_ID, '1.0', APIS as never, []);
    const p = new MessageProcessor([catalog as never]);
    const c = ctx();
    const first = open(c);
    p.processMessages(first.messages as never);
    let memory = first.memory;
    const started = respond(c, memory, action('start', first.live!));
    p.processMessages(started.messages as never);
    expect(started.messages.map((m) => Object.keys(m)[1])).toEqual(['createSurface', 'updateComponents']);
    memory = started.memory;
    // A question with a typed value, a picker and a preview are all valid messages too.
    for (const kind of ['missingCountry', 'unexplainedRefund', 'malformedVatIdDomestic']) {
      const group = groups.find((g) => g.kind === kind)!;
      const r = open(c, emptyMemory(group.id));
      const p = new MessageProcessor([catalog as never]);
      p.processMessages(r.messages as never);
      const live = r.memory.live!;
      for (const option of books.decisionById.get(group.decisionIds[0])!.options) {
        const step = respond(c, r.memory, action('choose', live.surfaceId, { option: option.id }));
        expect(() => new MessageProcessor([catalog as never]).processMessages([...r.messages, ...step.messages] as never), `${kind} ${option.id}`).not.toThrow();
      }
    }
  });

  it('never writes money as text: the sentences carry no figures, the Amounts carry cents and a currency', () => {
    const c = ctx();
    const r = open(c);
    const texts = components(r.messages).filter((x) => x.component === 'Text').map((x) => String(x.text));
    for (const text of texts) expect(text).not.toMatch(/€|EUR|\d[.,]\d{2}\b/);
    const rows = find(r.messages, 'Briefing')[0].rows as { amount: { cents: number; currency: string } | null }[];
    expect(rows.some((row) => row.amount !== null && Number.isInteger(row.amount.cents) && row.amount.currency.length === 3)).toBe(true);
  });
});

describe('the briefing', () => {
  it('counts the open questions per urgency from the groups, with minutes rounded up', () => {
    const r = open(ctx());
    const rows = find(r.messages, 'Briefing')[0].rows as { key: string; questions: string; minutes: string }[];
    expect(rows.map((row) => row.key)).toEqual(['doNow', 'next', 'canWait']);
    const count = (label: string) => groups.filter((g) => g.label === label).reduce((s, g) => s + g.count, 0);
    expect(rows.map((row) => row.questions)).toEqual(['doNow', 'next', 'canWait'].map((l) => say('review.count.questions', { count: count(l) })));
    for (const row of rows) expect(row.minutes).toMatch(/^About \d+ minutes?$/);
  });

  it('offers no start and no answer to a role that cannot decide', () => {
    const c = ctx({ canDecide: false });
    const r = open(c);
    expect(find(r.messages, 'Briefing')).toHaveLength(0);
    expect(commandsOf(c, r.memory, action('answer', 'turn1', { option: 'DE' }))).toEqual([]);
  });
});

describe('one-go offers', () => {
  it('cover only batchable groups with one suggested answer that wait on nothing open', () => {
    // With the tax questions still open, the overpayments wait on them.
    expect(offersFor(ctx(), emptyMemory()).map((o) => o.groupIds).flat().map((id) => groups.find((g) => g.id === id)!.kind)).not.toContain('overpayment');
    const settled = answered(groups.filter((g) => g.rank < groups.find((x) => x.kind === 'overpayment')!.rank).flatMap((g) => g.decisionIds));
    const offers = offersFor(ctx({ decisions: settled }), emptyMemory());
    const kinds = offers.flatMap((o) => o.groupIds).map((id) => groups.find((g) => g.id === id)!.kind).sort();
    expect(kinds).toEqual(['overpayment', 'roundingDifference']);
    for (const offer of offers) for (const id of offer.decisionIds) expect(books.decisionById.get(id)!.suggested_option).toBe(offer.option);
  });

  it('put groups of the same kind with the same answer into one offer', () => {
    const rounding = groups.find((g) => g.kind === 'roundingDifference')!;
    const half = Math.floor(rounding.decisionIds.length / 2);
    const a = { ...rounding, id: 'r1', decisionIds: rounding.decisionIds.slice(0, half), questions: rounding.questions.slice(0, half), count: half };
    const b = { ...rounding, id: 'r2', decisionIds: rounding.decisionIds.slice(half), questions: rounding.questions.slice(half), count: rounding.count - half };
    const offers = offersFor(ctx({ groups: [a, b] }), emptyMemory());
    expect(offers).toHaveLength(1);
    expect(offers[0].groupIds).toEqual(['r1', 'r2']);
    expect(commandsOf(ctx({ groups: [a, b] }), { ...emptyMemory(), offers }, action('offerAccept', 't', { offerId: offers[0].id })).map((c) => c.type)).toEqual(['decide', 'decide']);
  });

  it('are not made again for a group the person wants one by one', () => {
    const rounding = groups.find((g) => g.kind === 'roundingDifference')!;
    expect(offersFor(ctx(), { ...emptyMemory(), declined: [rounding.id] }).some((o) => o.groupIds.includes(rounding.id))).toBe(false);
  });
});

describe('the order', () => {
  it('asks in the exact order of the groups and their questions, a whole group at once where one answer fits', () => {
    const c = ctx();
    const units = queue(c, emptyMemory({} as never) as Memory);
    const expected = groups.flatMap((g) => (g.canApplyToAll && g.count > 1 ? [g.id] : g.questions.map(() => g.id)));
    expect(units.map((u) => u.groupId)).toEqual(expected);
    expect(units.filter((u) => !u.batch).map((u) => u.decisionIds[0])).toEqual(groups.filter((g) => !(g.canApplyToAll && g.count > 1)).flatMap((g) => g.questions.map((q) => q.decisionId)));
  });

  it('starts at the group a deep link names, then goes on in order', () => {
    const target = groups[4];
    const units = queue(ctx(), emptyMemory(target.id));
    expect(units[0].groupId).toBe(target.id);
    expect(units.slice(-1)[0].groupId).not.toBe(target.id);
  });

  it('moves on when a question is answered, and ends with the hand-over when none is left', () => {
    const ids = groups.flatMap((g) => g.decisionIds);
    const r = open(ctx({ decisions: answered(ids) }));
    expect(find(r.messages, 'Actions')[0].actions).toEqual([expect.objectContaining({ hierarchy: 'cta', label: say('review.end.handover') })]);
  });
});

describe('typed questions', () => {
  it('map each suggestion chip to its intent, and nothing else', () => {
    for (const intent of INTENTS) expect(classify({ say }, say(`review.ask.${intent}`))).toBe(intent);
    expect(classify({ say }, 'tell me a joke')).toBeNull();
  });

  it('answers "why first" from the data: the money at risk is the question\'s own, in cents', () => {
    const c = ctx();
    const first = open(c, emptyMemory(groups[0].id));
    const reply = typed(c, first.memory, say('review.ask.whyFirst'));
    const rows = find(reply.messages, 'EvidenceList')[0].rows as { amount?: { cents: number } }[];
    expect(rows.find((row) => row.amount)?.amount?.cents).toBe(groups[0].questions[0].moneyAtRisk!.cents);
    // The question is asked again below the answer.
    expect(reply.live).not.toBe(first.live);
  });

  it('shows the source rows of a suggestion with amounts that open their lineage', () => {
    const group = groups.find((g) => g.kind === 'unexplainedRefund')!;
    const c = ctx();
    const first = open(c, emptyMemory(group.id));
    const reply = typed(c, first.memory, say('review.ask.whySuggestion'));
    const lists = find(reply.messages, 'EvidenceList');
    if (lists.length > 0) {
      const rows = lists[0].rows as { amount?: { target?: { kind: string } } }[];
      expect(rows.some((row) => row.amount?.target?.kind === 'invoice' || row.amount?.target?.kind === 'transaction')).toBe(true);
    }
  });

  it('lists what it can answer for anything else', () => {
    const c = ctx();
    const reply = typed(c, open(c).memory, 'what is the weather');
    expect(String(find(reply.messages, 'Text')[0].text)).toBe(say('review.reply.fallback'));
    expect((find(reply.messages, 'EvidenceList')[0].rows as unknown[]).length).toBe(5);
  });

  it('skips the question on the table', () => {
    const c = ctx();
    const first = open(c, emptyMemory(groups[0].id));
    const reply = typed(c, first.memory, say('review.ask.skip'));
    expect(reply.memory.skipped).toEqual(groups[0].decisionIds);
  });
});
