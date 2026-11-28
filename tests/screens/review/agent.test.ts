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
  canSeeContactDetails: true, company: 'Test GmbH', locale: 'de-DE', wordsLocale: 'en', now: new Date('2026-11-26T10:00:00Z'), say, ...extra,
});
const answered = (ids: string[], option = 'x') => Object.fromEntries(ids.map((id) => [id, { option, by: 'finance_lead', at: '2026-11-25T09:00:00.000Z' }]));
const action = (name: string, surfaceId: string, context: Record<string, unknown> = {}): AgentAction => ({ name, surfaceId, sourceComponentId: 'x', context });
const components = (messages: A2uiMessage[]): A2uiComponent[] => messages.flatMap((m) => ('updateComponents' in m ? m.updateComponents.components : []));
const groupOfKind = (kind: string) => groups.find((g) => g.kind === kind)!;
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
    expect(started.messages.map((m) => Object.keys(m)[1])).toEqual(['createSurface', 'updateComponents', 'updateComponents', 'updateComponents']);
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
    // Every blocker is still open here, so a question that waits is asked on its own, after the batch of the others.
    const free = (g: DecisionGroup) => g.questions.filter((q) => q.blockedBy.length === 0);
    const held = (g: DecisionGroup) => g.questions.filter((q) => q.blockedBy.length > 0);
    const batched = (g: DecisionGroup) => g.canApplyToAll && free(g).length > 1;
    const expected = groups.flatMap((g) => (batched(g) ? [g.id, ...held(g).map(() => g.id)] : g.questions.map(() => g.id)));
    expect(units.map((u) => u.groupId)).toEqual(expected);
    expect(units.filter((u) => !u.batch).map((u) => u.decisionIds[0])).toEqual(groups.flatMap((g) => (batched(g) ? held(g) : g.questions).map((q) => q.decisionId)));
  });

  it('starts at the group a deep link names, then goes on in order', () => {
    const target = groups[4];
    const units = queue(ctx(), emptyMemory(target.id));
    expect(units[0].groupId).toBe(target.id);
    expect(units.slice(-1)[0].groupId).not.toBe(target.id);
  });

  it('moves on when a question is answered, and ends with the hand-over when none is left', () => {
    const ids = groups.flatMap((g) => g.decisionIds);
    const c0 = ctx({ decisions: answered(ids) });
    const r = open(c0);
    // Decision 204: everything answered is celebrated, with the way to the hand-over.
    const [party] = find(r.messages, 'Celebration');
    expect(party.title).toBe(say('review.celebrate.title'));
    expect(party.handoverLabel).toBe(say('review.end.handover'));
    expect((party.stats as { value: string }[])[0].value).toBe(new Intl.NumberFormat(c0.locale).format(ids.length));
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
    const parts = find(reply.messages, 'Explanation').flatMap((x) => (x.paragraphs as { parts: { amount?: { cents: number } }[] }[]).flatMap((p) => p.parts));
    expect(parts.find((part) => part.amount)?.amount?.cents).toBe(groups[0].questions[0].moneyAtRisk!.cents);
    // The question stays where it is, with its answers above the chatbox: the reply is a turn of its own.
    expect(reply.live).toBeNull();
    expect(reply.memory.live).toEqual(first.memory.live);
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
    expect((find(reply.messages, 'EvidenceList')[0].rows as unknown[]).map((row) => (row as { label: string }).label)).toEqual([say('review.ask.left'), say('review.ask.whyFirst')]);
  });

  it('skips the question on the table', () => {
    const c = ctx();
    const first = open(c, emptyMemory(groups[0].id));
    const reply = typed(c, first.memory, say('review.ask.skip'));
    expect(reply.memory.skipped).toEqual(groups[0].decisionIds);
  });
});

describe('a question that waits for another', () => {
  const group = (kind: string) => groups.find((g) => g.kind === kind)!;
  const blocked = () => groups.flatMap((g) => g.questions.filter((q) => q.blockedBy.length > 0).map((q) => q.decisionId));
  const titleOf = (g: DecisionGroup) => say(g.titleKey, g.params as Record<string, string | number>);
  /** The rounding group's memory with every free question left for later, so the first question asked is one that waits. */
  const heldFirst = (): Memory => {
    const rounding = group('roundingDifference');
    return { ...emptyMemory(rounding.id), skipped: rounding.decisionIds.filter((id) => !blocked().includes(id)) };
  };

  it('is never in a batch card or a one-go offer while what it waits for is open', () => {
    expect(blocked().length).toBeGreaterThan(0);
    for (const memory of [emptyMemory(), { ...emptyMemory(), skipped: group('possibleDuplicatePartner').decisionIds }]) {
      for (const unit of queue(ctx(), memory)) if (unit.batch) expect(unit.decisionIds.filter((id) => blocked().includes(id))).toEqual([]);
      expect(offersFor(ctx(), memory).flatMap((o) => o.decisionIds).filter((id) => blocked().includes(id))).toEqual([]);
    }
  });

  it('is part of the batch again once what it waited for is answered', () => {
    const rounding = group('roundingDifference');
    const open = queue(ctx({ decisions: answered(groups.flatMap((g) => g.questions.filter((q) => rounding.questions.some((r) => r.blockedBy.includes(q.decisionId))).map((q) => q.decisionId))) }), emptyMemory(rounding.id));
    expect(open.find((u) => u.groupId === rounding.id)!.decisionIds).toEqual(rounding.decisionIds);
  });

  it('says what it waits on in words: the title of the group, as a link back to it, and never a raw id', () => {
    const r = open(ctx(), heldFirst());
    const card = find(r.messages, 'QuestionCard')[0];
    const waits = card.waits as { label: string; links: { label: string; onPress: { event: { name: string; context: { groupId: string } } } }[] };
    expect(waits.label).toBe(say('review.card.waits'));
    const duplicate = group('possibleDuplicatePartner');
    expect(waits.links.map((l) => l.label)).toContain(titleOf(duplicate));
    expect(waits.links.every((l) => !/D\d{4}/.test(l.label))).toBe(true);
    expect(waits.links.map((l) => l.onPress.event)).toContainEqual({ name: 'goTo', context: { groupId: duplicate.id } });
  });

  it('goes to the group it waits on when the link is pressed, even if that was left for later, and puts the card aside', () => {
    const duplicate = group('possibleDuplicatePartner');
    const memory = { ...heldFirst(), skipped: [...heldFirst().skipped, ...duplicate.decisionIds] };
    const c = ctx();
    const first = open(c, memory);
    const next = respond(c, first.memory, action('goTo', first.live!, { groupId: duplicate.id }));
    expect(find(next.messages, 'QuestionCard')[0].title).toBe(say('review.question.possibleDuplicatePartner'));
    expect(String(find(next.messages, 'Text').find((x) => x.id === 'result')!.text)).toBe(say('review.setAside', { title: titleOf(group('roundingDifference')) }));
    expect(next.address).toEqual({ groupId: duplicate.id });
  });

  it('is named in "Why first?" while it is open, by title, and no longer once it is answered', () => {
    const c = ctx();
    const first = open(c, heldFirst());
    const why = (context: AgentContext, memory: Memory) =>
      find(typed(context, memory, say('review.ask.whyFirst')).messages, 'Explanation').flatMap((x) => (x.paragraphs as { parts: { text?: string }[] }[]).map((p) => p.parts.map((part) => part.text ?? '').join('')));
    const before = why(c, first.memory);
    expect(before.some((text) => text.includes('It waits for ') && !/D\d{4}/.test(text))).toBe(true);
    expect(before.every((text) => !/D\d{4}/.test(text))).toBe(true);
    expect(before.some((text) => text.includes(titleOf(group('possibleDuplicatePartner'))))).toBe(true);
    const after = ctx({ decisions: answered([...group('possibleDuplicatePartner').decisionIds, ...group('missingCountry').decisionIds]) });
    expect(why(after, { ...first.memory }).some((text) => text.includes('It waits for '))).toBe(false);
  });
});

describe('undo and the card on the table', () => {
  it('replaces the live card with a muted line, so the question is never on the thread twice', () => {
    const c = ctx();
    const first = open(c, emptyMemory(groups[0].id));
    const next = respond(c, first.memory, action('undo', 'turn0', { decisionIds: [groups[1].decisionIds[0]] }));
    const retired = next.messages.filter((m) => 'updateComponents' in m && m.updateComponents.surfaceId === first.live);
    expect(retired).toHaveLength(1);
    expect(components(retired).map((x) => x.component)).toEqual(['Stack', 'Text']);
    expect(find(next.messages, 'QuestionCard')).toHaveLength(1);
    expect(next.memory.live!.surfaceId).not.toBe(first.live);
  });
});

describe('an answer from a suggestion is held to the same checks as a confirm', () => {
  it('stores no country that is not one, nor a record that is not among the candidates', () => {
    const c = ctx();
    const country = groupOfKind('missingCountry');
    const r = open(c, emptyMemory(country.id));
    const live = r.memory.live!;
    expect(commandsOf(c, r.memory, action('answer', live.surfaceId, { option: 'other', value: 'not a country' }))).toEqual([]);
    expect(commandsOf(c, r.memory, action('answer', live.surfaceId, { option: 'other', value: 'DE' }))).toEqual([expect.objectContaining({ type: 'decide', value: 'DE' })]);
    const receipts = groupOfKind('unmatchedReceipt');
    const p = open(c, emptyMemory(receipts.id));
    expect(commandsOf(c, p.memory, action('answer', p.memory.live!.surfaceId, { option: 'assign_invoice', value: 'NOT-A-RECORD' }))).toEqual([]);
    expect(commandsOf(c, p.memory, action('answer', p.memory.live!.surfaceId, { option: 'assign_invoice' }))).toEqual([]);
  });
});


// ---- Q20: the card holds the context, the answers sit above the chatbox ----------------------------------------------------

import { titleParams } from '../../../src/screens/decisions/model';
import { answerFor, completionsFor } from '../../../src/screens/review/agent/agent';
import { chipsFor, composerOf } from '../../../src/screens/review/agent/dock';

/** The components a reply put on a surface, last message last. */
const on = (messages: A2uiMessage[], surface: string): A2uiComponent[] => components(messages.filter((m) => 'updateComponents' in m && m.updateComponents.surfaceId === surface));
type Button = { label: string; hierarchy: string; onPress: { event: { name: string; context?: Record<string, unknown> } }; focus?: boolean };
const buttonsOn = (messages: A2uiMessage[]): Button[] => (on(messages, 'answers').find((x) => x.component === 'Suggestions')?.buttons as Button[] | undefined) ?? [];
const chipsOn = (messages: A2uiMessage[]): string[] => ((on(messages, 'context').find((x) => x.component === 'ContextQuestions')?.questions as { label: string }[] | undefined) ?? []).map((q) => q.label);
const partnerNameOf = (group: DecisionGroup) => String(titleParams(books, group).partner);

describe('the question card holds the context only', () => {
  it('asks the question as a plain question, with the partner as a parameter, and keeps no answer controls', () => {
    const group = groupOfKind('missingCountry');
    const card = find(open(ctx(), emptyMemory(group.id)).messages, 'QuestionCard')[0];
    expect(card.title).toBe(say('review.question.missingCountry', { partner: partnerNameOf(group) }));
    expect(String(card.title)).toMatch(/^In which country is .+ based\?$/);
    for (const gone of ['options', 'selected', 'effect', 'moreLabel', 'labels', 'onSkip', 'onWhy', 'onWhyAnswer']) expect(card).not.toHaveProperty(gone);
    expect(card.onRecords).toEqual({ event: { name: 'records', context: { decisionIds: group.decisionIds } } });
  });

  it('puts what we found and the suggestion with its source in one block', () => {
    const group = groupOfKind('missingCountry');
    const card = find(open(ctx(), emptyMemory(group.id)).messages, 'QuestionCard')[0];
    const details = card.details as { label: string; text?: string }[];
    expect(details.map((row) => row.label)).toEqual(expect.arrayContaining([say('decisions.evidence.partner.country'), say('decisions.evidence.partner.vatId')]));
    expect(card.suggestion).toEqual({ sentence: expect.stringMatching(/starts with DE/), source: expect.stringMatching(/^Source:/) });
  });

  it('has a question title for every kind of group, in both profiles', () => {
    for (const customer of ['nordlicht', 'example-saas']) {
      const t = createTranslator(loadProfile(customer), { dev: false }).t;
      for (const g of groups) expect(t(`review.question.${g.kind}`, titleParams(books, g)), `${customer} ${g.kind}`).not.toMatch(/review\.question/);
    }
  });
});

describe('the answers above the chatbox', () => {
  it('are the options of the question, the suggested one first and coral, then Skip for now', () => {
    const group = groupOfKind('missingCountry');
    const r = open(ctx(), emptyMemory(group.id));
    const buttons = buttonsOn(r.messages);
    expect(buttons.map((b) => b.label)).toEqual(['Germany', 'Another country', say('review.answer.contact', { partner: partnerNameOf(group) }), say('review.ask.skip')]);
    expect(buttons.map((b) => b.hierarchy)).toEqual(['cta', 'secondary', 'secondary', 'secondary']);
    expect(buttons.filter((b) => b.focus).map((b) => b.label)).toEqual(['Germany']);
    expect(buttons.map((b) => b.onPress.event.name)).toEqual(['answer', 'choose', 'choose', 'skip']);
    expect(r.focus).toBe('dock');
  });

  it('say "Contact <partner>" where the question can be put to the customer', () => {
    const group = groupOfKind('malformedVatIdDomestic');
    const buttons = buttonsOn(open(ctx(), emptyMemory(group.id)).messages);
    expect(buttons.map((b) => b.label)).toContain(say('review.answer.contact', { partner: partnerNameOf(group) }));
    expect(buttons.filter((b) => b.hierarchy === 'cta').length).toBeLessThanOrEqual(1);
  });

  it('show a question put to the customer when opened at it, left open with the way to withdraw (decisions 193, 195)', () => {
    const group = groupOfKind('malformedVatIdDomestic');
    const id = group.decisionIds[0];
    const c = ctx({ waiting: { [id]: { by: 'finance_lead', at: '2026-11-28T10:00:00.000Z', to: 'a@b.example', subject: 's', body: 'b' } } as never });
    const r = open(c, emptyMemory(group.id));
    // Decision 194: a card with the tags every question has, and the two ways on.
    const [card] = find(r.messages, 'WaitingCard');
    expect(card).toBeTruthy();
    expect(card.urgency).toBeTruthy();
    expect(card.category).toBe(say(`shell.tier.${group.tier}`));
    expect(r.live).not.toBeNull();
    expect(commandsOf(c, r.memory, action('withdraw', r.live!, { decisionIds: [id] }))).toEqual([{ type: 'withdrawAsk', decisionIds: [id] }]);
    // Decision 196: the answer can be given here without withdrawing the e-mail.
    const answering = respond(c, r.memory, action('answerWaiting', r.live!, { decisionIds: [id], groupId: group.id }));
    expect(answering.memory.live?.decisionIds).toEqual([id]);
    expect(find(answering.messages, 'QuestionCard')).toHaveLength(1);
    // Keep waiting: on with the rest, nothing changes in the books.
    expect(commandsOf(c, r.memory, action('keepWaiting', r.live!, {}))).toEqual([]);
    const kept = respond(c, r.memory, action('keepWaiting', r.live!, {}));
    expect(kept.memory.focusGroupId).toBeNull();
  });

  it('let a set be answered one by one (decision 190)', () => {
    const group = groups.find((g) => g.decisionType === 'uncertain_classification' && g.count > 1)!;
    const c = ctx();
    const r = open(c, emptyMemory(group.id));
    expect(r.memory.live?.batch).toBe(true);
    const labels = buttonsOn(r.messages).map((b) => b.label);
    expect(labels).toContain(say('review.offer.apart'));
    const walked = respond(c, r.memory, action('oneByOne', r.memory.live!.surfaceId, {}));
    expect(walked.memory.live?.groupId).toBe(group.id);
    expect(walked.memory.live?.batch).toBe(false);
    expect(walked.memory.live?.decisionIds).toHaveLength(1);
  });

  it('hold the two choices of a one-go offer, and no coral button', () => {
    const settled = answered(groups.filter((g) => g.rank < groupOfKind('overpayment').rank).flatMap((g) => g.decisionIds));
    const r = open(ctx({ decisions: settled }), emptyMemory(groupOfKind('overpayment').id));
    const buttons = buttonsOn(r.messages);
    expect(buttons.map((b) => b.label)).toEqual([say('review.offer.accept.overpayment', { count: groupOfKind('overpayment').count }), say('review.offer.apart')]);
    expect(buttons.some((b) => b.hierarchy === 'cta')).toBe(false);
  });

  it('are empty for a role that cannot decide', () => {
    const r = open(ctx({ canDecide: false }));
    expect(buttonsOn(r.messages)).toEqual([]);
    expect(chipsOn(r.messages)).toEqual([]);
  });

  it('give the question after an answer its own reply: what changed, and the answered row with Undo', () => {
    const group = groupOfKind('missingCountry');
    const c0 = ctx();
    const first = open(c0, emptyMemory(group.id));
    const stored = ctx({ decisions: answered(group.decisionIds, 'DE') });
    const next = respond(stored, first.memory, action('answer', 'answers', { option: 'DE', said: 'Germany' }));
    expect(find(next.messages, 'EffectCard')[0].compact).toBe(true);
    expect(find(next.messages, 'AnsweredItem')[0].decisionIds).toEqual(group.decisionIds);
    expect(find(next.messages, 'QuestionCard')).toHaveLength(1); // the next question
    expect(next.focus).toBe('dock');
  });
});

describe('what is typed in the chatbox', () => {
  const missing = () => groupOfKind('missingCountry');
  const live = (c = ctx()) => open(c, emptyMemory(missing().id));

  it('answers when it names an answer, like the button does', () => {
    const c = ctx();
    const r = live(c);
    expect(answerFor(c, r.memory, 'Germany')).toMatchObject({ name: 'answer', context: { option: 'DE' } });
    expect(answerFor(c, r.memory, '  germany ')).toMatchObject({ name: 'answer', context: { option: 'DE' } });
    expect(answerFor(c, r.memory, 'another country')).toMatchObject({ name: 'choose', context: { option: 'other' } });
  });

  it('gives a country that is not an option as a value, and asks for nothing it cannot check', () => {
    const c = ctx();
    const r = live(c);
    expect(answerFor(c, r.memory, 'Netherlands')).toMatchObject({ name: 'give', context: { option: 'other', value: 'NL' } });
    expect(answerFor(c, r.memory, 'nl')).toMatchObject({ name: 'give', context: { option: 'other', value: 'NL' } });
    expect(answerFor(c, r.memory, 'Narnia')).toBeNull();
  });

  it('is a question for the agent when it is neither', () => {
    const c = ctx();
    const r = live(c);
    expect(answerFor(c, r.memory, 'why')).toBeNull();
    const reply = typed(c, r.memory, 'why');
    expect(find(reply.messages, 'Explanation')).toHaveLength(2);
    expect(JSON.stringify(find(reply.messages, 'Explanation')[0].paragraphs)).toContain('of 100');
  });

  it('takes no answer from a role that cannot decide, or after sign-off', () => {
    const r = live();
    expect(answerFor(ctx({ canDecide: false }), r.memory, 'Germany')).toBeNull();
    expect(answerFor(ctx({ signedOff: true }), r.memory, 'Germany')).toBeNull();
  });

  it('activates the chatbox for "Another country": the placeholder asks for the country and it suggests countries as you type', () => {
    const c = ctx();
    const r = live(c);
    expect(composerOf(c, r.memory)).toEqual({ placeholder: say('review.placeholder.country'), typing: null });
    const chosen = respond(c, r.memory, action('choose', 'answers', { option: 'other' }));
    expect(chosen.focus).toBe('composer');
    expect(chosen.composer).toEqual({ placeholder: say('review.typing.country'), typing: 'country' });
    expect(completionsFor(c, chosen.memory, 'nether').options.map((o) => o.label)[0]).toBe('Netherlands');
    expect(completionsFor(c, chosen.memory, 'ger').options.map((o) => o.label)).toContain('Germany');
    expect(completionsFor(c, chosen.memory, '').options).toEqual([]);
    // Choosing one shows its effect first, with Confirm; the answer is stored with the value.
    const given = respond(c, chosen.memory, action('give', 'answers', { option: 'other', value: 'NL' }));
    expect(find(given.messages, 'AnswerPreview')).toHaveLength(1);
    const confirm = action('confirm', 'turn', { option: 'other', value: 'NL' });
    expect(commandsOf(c, given.memory, confirm)).toEqual([expect.objectContaining({ type: 'decide', option: 'other', value: 'NL' })]);
  });

  it('suggests the candidates for a credit note, and takes one of their numbers', () => {
    const group = groupOfKind('unexplainedRefund');
    const c = ctx();
    const r = open(c, emptyMemory(group.id));
    const chosen = respond(c, r.memory, action('choose', 'answers', { option: 'pick_credit_note' }));
    expect(chosen.composer.typing).toBe('credit_note');
    const options = completionsFor(c, chosen.memory, '').options;
    expect(options.length).toBeGreaterThan(0);
    expect(options[0].amount).toMatchObject({ currency: expect.stringMatching(/^[A-Z]{3}$/) });
    expect(answerFor(c, chosen.memory, options[0].label)).toMatchObject({ name: 'give', context: { option: 'pick_credit_note', value: options[0].value } });
    expect(answerFor(c, chosen.memory, 'not-a-record')).toBeNull();
  });

  it('checks a VAT id against the format, and says what is wrong with it', () => {
    const group = groupOfKind('malformedVatIdDomestic');
    const c = ctx();
    const chosen = respond(c, open(c, emptyMemory(group.id)).memory, action('choose', 'answers', { option: 'enter' }));
    expect(chosen.composer.typing).toBe('vatId');
    expect(completionsFor(c, chosen.memory, 'DE12345').hint).toMatch(/DE12345 has 5 digits/);
    expect(completionsFor(c, chosen.memory, 'de 123 456 789').options.map((o) => o.value)).toEqual(['DE123456789']);
    expect(answerFor(c, chosen.memory, 'de 123 456 789')).toMatchObject({ name: 'give', context: { option: 'enter', value: 'DE123456789' } });
  });
});

describe('the questions under the chatbox', () => {
  it('change with the task: briefing, a question, a VAT id, a payment to match, a one-go offer and the end', () => {
    const c = ctx();
    const sets = new Map<string, string[]>();
    sets.set('briefing', chipsOn(open(c).messages));
    sets.set('question', chipsOn(open(c, emptyMemory(groupOfKind('missingCountry').id)).messages));
    sets.set('vatId', chipsOn(open(c, emptyMemory(groupOfKind('malformedVatIdDomestic').id)).messages));
    const refund = open(c, emptyMemory(groupOfKind('unexplainedRefund').id));
    sets.set('pick', chipsOn(respond(c, refund.memory, action('choose', 'answers', { option: 'pick_credit_note' })).messages));
    const settled = answered(groups.filter((g) => g.rank < groupOfKind('overpayment').rank).flatMap((g) => g.decisionIds));
    sets.set('offer', chipsOn(open(c).messages.length > 0 ? open(ctx({ decisions: settled }), emptyMemory(groupOfKind('overpayment').id)).messages : []));
    sets.set('end', chipsOn(open(ctx({ decisions: answered(groups.flatMap((g) => g.decisionIds)) })).messages));
    const unique = new Set([...sets.values()].map((labels) => labels.join('|')));
    expect(unique.size).toBe(sets.size);
    expect(sets.get('question')).toEqual([say('review.ask.whyFirst'), say('review.ask.whySuggestion'), say('review.ask.changes'), say('review.ask.left'), say('review.ask.records')]);
    expect(sets.get('vatId')).toContain(say('review.ask.format'));
    expect(sets.get('pick')).toContain(say('review.ask.candidates'));
    expect(sets.get('end')).toContain(say('review.ask.answered'));
  });

  it('are actions of their own: asking one shows its answer as a turn and leaves the question where it is', () => {
    const c = ctx();
    const r = open(c, emptyMemory(groupOfKind('missingCountry').id));
    const asked = respond(c, r.memory, action('ask', 'context', { intent: 'whySuggestion', said: 'Why this answer?' }));
    expect(asked.added).toHaveLength(1);
    expect(asked.memory.live).toEqual(r.memory.live);
    expect(chipsFor(c, asked.memory)).toEqual(chipsFor(c, r.memory));
  });

  it('show the records of a question: the evidence blocks, with their source rows', () => {
    const group = groupOfKind('missingCountry');
    const c = ctx();
    const memory = open(c, emptyMemory(group.id)).memory;
    // The records open in the panel beside the conversation (decision 166): a command for the app, a line in the thread.
    const record = action('records', 'turn1', { decisionIds: group.decisionIds });
    expect(commandsOf(c, memory, record)).toEqual([{ type: 'openRecord', target: { kind: 'partner', id: c.books.decisionById.get(group.decisionIds[0])!.references[0].partner } }]);
    const asked = respond(c, memory, record);
    expect(find(asked.messages, 'Records')).toHaveLength(0);
  });
  it('open every record of a question that answers several at once, as one list', () => {
    // Decision 188: "Show the records" on a set opens all of its invoices or payments, not only the first.
    const group = groupOfKind('overpayment');
    const c = ctx();
    const memory = open(c, emptyMemory(group.id)).memory;
    const [command] = commandsOf(c, memory, action('records', 'turn1', { decisionIds: group.decisionIds }));
    expect(command.type).toBe('openRecord');
    const target = (command as { target: { kind: string; screen?: string; filter?: { invoiceIds?: string[]; transactionIds?: string[] } } }).target;
    expect(target.kind).toBe('selection');
    expect(target.screen).toBe('records');
    expect((target.filter?.invoiceIds?.length ?? 0) + (target.filter?.transactionIds?.length ?? 0)).toBeGreaterThanOrEqual(group.count);
  });
});
