// Q22 (decision #128): every context question adds what the card doesn't say. These tests read the agent's
// replies as A2UI messages, and check the figures in them against a recompute from the books.
import { beforeAll, describe, expect, it } from 'vitest';
import { sumCents, toCents } from '../../../src/data/money';
import { groupDecisions, partnerOf, supplyRule } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { createTranslator, loadProfile, resolvePriorityRules } from '../../../src/profile';
import { selectionRows } from '../../../src/screens/lineage/rows';
import { emptyMemory, open, respond, typed } from '../../../src/screens/review/agent/agent';
import type { A2uiComponent, A2uiMessage, AgentAction, AgentContext, ExplanationParagraph, Memory, Reply } from '../../../src/screens/review/agent/types';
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
const action = (name: string, context: Record<string, unknown> = {}): AgentAction => ({ name, surfaceId: 'x', sourceComponentId: 'x', context });
const components = (messages: A2uiMessage[]): A2uiComponent[] => messages.flatMap((m) => ('updateComponents' in m ? m.updateComponents.components : []));
const paragraphsOf = (reply: Reply): ExplanationParagraph[] => components(reply.messages).filter((c) => c.component === 'Explanation').flatMap((c) => c.paragraphs as ExplanationParagraph[]);
/** A paragraph as it reads, an amount as its label in brackets. */
const readText = (paragraph: ExplanationParagraph) => paragraph.parts.map((part) => ('text' in part ? part.text : `[${part.amount.label}]`)).join('');
const textOf = (reply: Reply) => paragraphsOf(reply).map(readText).join('\n');
const amountsOf = (reply: Reply) => paragraphsOf(reply).flatMap((p) => p.parts.flatMap((part) => ('amount' in part ? [part.amount] : [])));
const firstOfKind = (kind: string) => groups.find((g) => g.kind === kind)!;
const ask = (c: AgentContext, memory: Memory, intent: 'changes' | 'whyFirst' | 'whySuggestion') => typed(c, memory, say(`review.ask.${intent}`));

/** The country question with a country typed for "Another country", as the thread has it after the value was given. */
function withCountry(code: string) {
  const c = ctx();
  const group = firstOfKind('missingCountry');
  const first = open(c, emptyMemory(group.id));
  const typing = respond(c, first.memory, action('choose', { option: 'other' }));
  const given = respond(c, typing.memory, action('give', { option: 'other', value: code }));
  return { c, group, memory: given.memory };
}

describe('"What changes in my books?" on the country question', () => {
  it('names the typed country, not "another country", and does not repeat the card', () => {
    const { c, memory } = withCountry('NL');
    const reply = ask(c, memory, 'changes');
    const text = textOf(reply);
    expect(text).toContain('Netherlands');
    expect(text).not.toMatch(/another country/i);
    // What the card and its effect already say is not said again, and the generic VAT line is gone.
    expect(text).not.toContain(say('effect.unknown.vatTreatment'));
    expect(text).not.toContain(say('effect.missingCountry.named', { country: 'NL' }));
    // Plain sentences: one explanation, no effect card, no list, no fold.
    const used = components(reply.messages).map((x) => x.component);
    expect(used).toContain('Explanation');
    expect(used).not.toContain('EffectCard');
    expect(used).not.toContain('EvidenceList');
    // The full explanation is one level down, in a fold (decision 133).
    expect(used).toContain('Fold');
  });

  it('shows the invoice count and the VAT figures that a recompute from the books gives, as amounts that carry cents', () => {
    const { c, group, memory } = withCountry('NL');
    const reply = ask(c, memory, 'changes');
    const partnerId = partnerOf(books, books.decisionById.get(group.decisionIds[0])!)!;
    const invoices = books.invoicesByPartner.get(partnerId)!;
    const net = sumCents(invoices.map((i) => toCents(i.booked.net.amount)));
    const vat = sumCents(invoices.map((i) => toCents(i.booked.vat.amount)));
    const dates = invoices.map((i) => i.date).sort();
    const text = textOf(reply);
    expect(text).toContain(`${invoices.length} invoices from `);
    expect(text).toContain(new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(dates[0])));
    const amounts = amountsOf(reply);
    expect(amounts.filter((a) => a.label === say('review.explain.label.vat')).map((a) => a.cents)).toContain(vat);
    expect(amounts.map((a) => a.cents)).toContain(net);
    for (const amount of amounts) {
      expect(Number.isInteger(amount.cents)).toBe(true);
      expect(amount.currency).toBe(books.baseCurrency);
    }
    // The largest invoice opens its own lineage.
    expect(amounts.some((a) => a.target?.kind === 'invoice' && books.invoiceById.has(a.target.id))).toBe(true);
    // No figure is typed into a sentence.
    for (const paragraph of paragraphsOf(reply)) for (const part of paragraph.parts) if ('text' in part) expect(part.text).not.toMatch(/€|EUR|\d,\d{2}\b/);
  });

  it('states the EU rule, how much VAT is at stake, and the conflict with the VAT id', () => {
    const { c, group, memory } = withCountry('NL');
    const text = textOf(ask(c, memory, 'changes'));
    const partner = books.partnerById.get(partnerOf(books, books.decisionById.get(group.decisionIds[0])!)!)!;
    expect(supplyRule(books, 'NL')).toBe('intraCommunity');
    expect(text).toContain('intra-community supply');
    expect(text).toMatch(/0 % only for a business customer with a valid Netherlands VAT id/);
    expect(text).toContain(`[${say('review.explain.label.vat')}] VAT is booked`);
    expect(text).toContain(`Their VAT id starts with ${partner.vat_id.slice(0, 2)}, which doesn't fit Netherlands.`);
    // What the data can't tell, and why, and what happens next.
    expect(text).toContain("The data doesn't say whether they are a business customer");
    expect(text).toContain('marked for rebooking');
    expect(text).toContain('provisional');
    expect(text).toContain('tax advisor');
  });

  it('follows the rule of the answer: domestic stays, outside the EU is an export', () => {
    expect(textOf(ask(withCountry('DE').c, withCountry('DE').memory, 'changes'))).toMatch(/domestic supply. The VAT stays/);
    const swiss = withCountry('CH');
    const text = textOf(ask(swiss.c, swiss.memory, 'changes'));
    expect(text).toContain('this is an export');
    expect(text).toContain('proof of export');
    expect(text).toContain("which doesn't fit Switzerland");
  });

  it('uses the answer in play: the one being previewed, else the suggested one', () => {
    const c = ctx();
    const group = firstOfKind('missingCountry');
    const first = open(c, emptyMemory(group.id));
    // Nothing in play: the suggestion (the VAT id says Germany).
    const suggestion = ask(c, first.memory, 'changes');
    expect(textOf(suggestion)).toContain('The country is set to Germany');
    // The option being previewed wins over the suggestion.
    const preview = respond(c, first.memory, action('choose', { option: 'DE' }));
    expect(textOf(ask(c, preview.memory, 'changes'))).toContain('The country is set to Germany');
    // "Another country" with no value yet: the reply says what depends on the country.
    const other = respond(c, first.memory, action('choose', { option: 'other' }));
    expect(textOf(ask(c, other.memory, 'changes'))).toContain('This depends on the country');
  });
});

describe('a sum over several records opens the rows behind it', () => {
  it('opens exactly the records of the sum, for net, VAT, excess and difference, and the selection adds up to the figure in the sentence', () => {
    const c = ctx();
    const sums = [say('review.explain.label.net'), say('review.explain.label.vat'), say('review.explain.label.excess'), say('review.explain.label.difference')];
    const measures = new Set<string>();
    let checked = 0;
    for (const group of groups) {
      const decision = books.decisionById.get(group.decisionIds[0])!;
      const r = open(c, emptyMemory(group.id));
      for (const option of [null, ...decision.options.map((o) => o.id)]) {
        const memory = option === null ? r.memory : respond(c, r.memory, action('choose', { option })).memory;
        for (const intent of ['changes', 'whySuggestion'] as const) {
          for (const amount of amountsOf(ask(c, memory, intent)).filter((a) => sums.includes(a.label) || a.target?.kind === 'selection')) {
            expect(amount.target, `${group.kind} ${amount.label}`).toBeDefined();
            if (amount.target!.kind !== 'selection') continue;
            const target = amount.target as never as Parameters<typeof selectionRows>[1];
            const { rows, total } = selectionRows(books, target, { groupOfPartner: new Map(), seeBankDetails: false, locale: 'de-DE' });
            expect(total.cents, `${group.kind} ${amount.label}`).toBe(amount.cents);
            expect(rows.length).toBeGreaterThan(1);
            measures.add(String(target.measure));
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect([...measures].sort()).toEqual(expect.arrayContaining(['difference', 'excess', 'net', 'vat']));
  });
});

describe('every question type explains its own changes', () => {
  const kindsOf = () => [...new Set(groups.map((g) => g.decisionType))];

  it('covers the eight kinds of question the engine asks', () => {
    expect(kindsOf().sort()).toEqual(['malformed_vat_id', 'missing_country', 'overpayment', 'possible_duplicate_partner', 'rounding_difference', 'uncertain_classification', 'unexplained_refund', 'unmatched_receipt']);
  });

  it('gives each one five paragraphs from the data, with its own words and no generic VAT line', () => {
    const c = ctx();
    const seen = new Map<string, string>();
    for (const type of kindsOf()) {
      const group = groups.find((g) => g.decisionType === type)!;
      const r = open(c, emptyMemory(group.id));
      const text = textOf(ask(c, r.memory, 'changes'));
      const paragraphs = paragraphsOf(ask(c, r.memory, 'changes'));
      expect(paragraphs.length, type).toBeGreaterThanOrEqual(4);
      expect(text, type).not.toContain(say('effect.unknown.vatTreatment'));
      expect(text, type).not.toContain('Your books don\'t show how VAT changes');
      expect(text, type).not.toMatch(/\[review\.|\{[a-z]/);
      // What it touches opens with a figure or a record of this kind, and no two kinds share their first paragraph.
      const lead = readText(paragraphs[0]);
      expect([...seen.values()], type).not.toContain(lead);
      seen.set(type, lead);
    }
    expect(seen.size).toBe(8);
  });

  it('says what each answer does, for every option of every kind (a value given where it needs one)', () => {
    const c = ctx();
    for (const group of groups) {
      const decision = books.decisionById.get(group.decisionIds[0])!;
      const r = open(c, emptyMemory(group.id));
      for (const option of decision.options) {
        const chosen = respond(c, r.memory, action('choose', { option: option.id }));
        const reply = ask(c, chosen.memory, 'changes');
        expect(paragraphsOf(reply).length, `${group.kind} ${option.id}`).toBeGreaterThanOrEqual(4);
        expect(textOf(reply), `${group.kind} ${option.id}`).not.toMatch(/\[review\.|\{[a-z]/);
      }
    }
  });

  it('explains an expense account with the invoices that move, and what happens to the input VAT', () => {
    const group = firstOfKind('uncertainClassification');
    const c = ctx();
    const r = open(c, emptyMemory(group.id));
    const option = books.decisionById.get(group.decisionIds[0])!.options.find((o) => books.accountById.has(o.id))!.id;
    const chosen = respond(c, r.memory, action('choose', { option }));
    const reply = ask(c, chosen.memory, 'changes');
    const text = textOf(reply);
    expect(text).toContain(option);
    expect(text).toMatch(/input VAT/);
    expect(amountsOf(reply).length).toBeGreaterThan(2);
  });

  it('explains a refund with the payment, the credit notes it could belong to, and what the book-it-elsewhere answer cannot show', () => {
    const group = firstOfKind('unexplainedRefund');
    const c = ctx();
    const r = open(c, emptyMemory(group.id));
    const other = respond(c, r.memory, action('choose', { option: 'book_other' }));
    const reply = ask(c, other.memory, 'changes');
    expect(amountsOf(reply).some((a) => a.target?.kind === 'transaction')).toBe(true);
    expect(textOf(reply)).toContain("The account is named only in the engine's text");
    expect(textOf(reply)).toContain('credit notes');
  });

  it('shows the effect on the open totals when a record is picked', () => {
    const group = firstOfKind('unmatchedReceipt');
    const c = ctx();
    const r = open(c, emptyMemory(group.id));
    const typing = respond(c, r.memory, action('choose', { option: 'assign_invoice' }));
    const candidate = books.invoices.find((i) => i.type === 'invoice' && i.direction === 'receivable' && toCents(i.payment.open.amount) > 0 && i.payment.open.currency === 'EUR')!;
    const picked = { ...typing.memory, live: { ...typing.memory.live!, option: 'assign_invoice', value: candidate.id, stage: 'preview' as const } };
    const reply = ask(c, picked, 'changes');
    expect(textOf(reply)).toContain(`settles invoice ${candidate.id}`);
    expect(amountsOf(reply).some((a) => a.target?.kind === 'total' && a.target.id === 'openReceivables')).toBe(true);
  });
});

describe('"Why is this first?"', () => {
  it('gives the parts of the score with real figures, and what waits on it', () => {
    const c = ctx();
    const group = firstOfKind('missingCountry');
    const question = group.questions[0];
    const r = open(c, emptyMemory(group.id));
    const reply = ask(c, r.memory, 'whyFirst');
    const text = textOf(reply);
    const u = c.rules.urgency;
    expect(text).toContain(`Scores ${question.score} of 100`);
    expect(text).toContain(`${Math.round(question.factors.consequence)} of ${u.maxPoints.consequence} points`); // check-allow: rounds points, not money
    expect(text).toContain(`${Math.round(question.factors.moneyAtRisk)} of ${u.maxPoints.moneyAtRisk} points`); // check-allow: rounds points, not money
    expect(text).toContain(`${question.blocks.length} other questions wait for this one`);
    expect(text).toContain(`of ${u.maxPoints.quick} points`);
    // The money at risk is the question's own, as an amount; what it unlocks is named by group.
    expect(amountsOf(reply).map((a) => a.cents)).toContain(question.moneyAtRisk!.cents);
    const glance = components(reply.messages).find((x) => x.component === 'Glance')!;
    expect(String((glance.links as { label: string }).label)).toContain(`Unlocks ${question.blocks.length} questions`);
    for (const id of new Set(question.blocks.map((b) => groups.find((g) => g.decisionIds.includes(b))!.id))) {
      const blocked = groups.find((g) => g.id === id)!;
      expect((glance.links as { links: { label: string }[] }).links.map((l) => l.label)).toContain(say(blocked.titleKey, blocked.params as Record<string, string | number>));
    }
  });

  it('explains the model first: the four parts with their maxima and the three labels with their thresholds, from the profile', () => {
    const c = ctx();
    const group = firstOfKind('missingCountry');
    const paragraphs = textOf(ask(c, open(c, emptyMemory(group.id)).memory, 'whyFirst'));
    const u = c.rules.urgency;
    for (const max of [u.maxPoints.consequence, u.maxPoints.moneyAtRisk, u.maxPoints.unblocks, u.maxPoints.quick]) expect(paragraphs).toContain(`(up to ${max})`);
    expect(paragraphs).toContain(`Do now, ${u.labels.doNow} and above`);
    expect(paragraphs).toContain(`Next, from ${u.labels.next}`);
    expect(paragraphs).toContain(`Can wait, below ${u.labels.next}`);
    // A profile that changes the numbers changes the text.
    const changed = ctx();
    changed.rules = { ...c.rules, urgency: { ...u, maxPoints: { ...u.maxPoints, consequence: 55 }, labels: { doNow: 70, next: 40 } } };
    const other = textOf(ask(changed, open(changed, emptyMemory(group.id)).memory, 'whyFirst'));
    expect(other).toContain('(up to 55)');
    expect(other).toContain('Do now, 70 and above');
    expect(other).toContain('Can wait, below 40');
  });

  it('says when no money is at risk and nothing waits on the question', () => {
    const c = ctx();
    const group = firstOfKind('malformedVatIdDomestic');
    const text = textOf(ask(c, open(c, emptyMemory(group.id)).memory, 'whyFirst'));
    expect(text).toContain('No money is at risk');
    expect(text).toContain('No other question waits for this one');
  });
});

describe('"Why this answer?"', () => {
  it('names what else was considered, and how sure the engine is', () => {
    const c = ctx();
    const group = firstOfKind('possibleDuplicatePartner');
    const decision = books.decisionById.get(group.decisionIds[0])!;
    const text = textOf(ask(c, open(c, emptyMemory(group.id)).memory, 'whySuggestion'));
    expect(text).toContain('The other options are');
    expect(text).toContain(decision.options.find((o) => o.id !== decision.suggested_option)!.label);
    expect(text).toContain('The engine is 93 % sure'.replace('93 %', new Intl.NumberFormat('de-DE', { style: 'percent' }).format(decision.confidence!)));
  });

  it('shows the current booking and the model\'s confidence for an expense account, and the source invoice as an amount that opens', () => {
    const c = ctx();
    const group = firstOfKind('uncertainClassification');
    const reply = ask(c, open(c, emptyMemory(group.id)).memory, 'whySuggestion');
    const text = textOf(reply);
    expect(text).toContain('The other accounts the engine offered are');
    expect(text).toContain('sure of the current booking');
    expect(amountsOf(reply).some((a) => a.target?.kind === 'invoice')).toBe(true);
  });

  it('says what it looked at when there is no suggestion', () => {
    const c = ctx();
    const group = firstOfKind('zeroRatedNoVatId');
    const text = textOf(ask(c, open(c, emptyMemory(group.id)).memory, 'whySuggestion'));
    expect(text).toContain('I have no suggestion');
    expect(text).toContain('passes the format check');
  });
});

describe('the same question asked again', () => {
  it('is not answered twice: the agent says the answer is above, and the thread scrolls back to it', () => {
    const { c, memory } = withCountry('NL');
    const first = ask(c, memory, 'changes');
    expect(first.scrollTo).toBeNull();
    const second = ask(c, first.memory, 'changes');
    expect(second.added).toHaveLength(1);
    expect(second.scrollTo).toBe(first.added[0]);
    expect(textOf(second)).toBe('');
    expect(String(components(second.messages).find((x) => x.component === 'Text')!.text)).toBe(say('review.reply.again'));
    // Asked a third time, it still points to the first.
    expect(ask(c, second.memory, 'changes').scrollTo).toBe(first.added[0]);
  });

  it('is said again when something else was asked in between, or when the answer is another one', () => {
    const { c, memory } = withCountry('NL');
    const first = ask(c, memory, 'changes');
    const between = ask(c, first.memory, 'whyFirst');
    const again = ask(c, between.memory, 'changes');
    expect(again.scrollTo).toBeNull();
    expect(textOf(again)).toBe(textOf(first));
    const swiss = withCountry('CH');
    const one = ask(swiss.c, swiss.memory, 'changes');
    const other = ask(swiss.c, { ...one.memory, live: { ...one.memory.live!, value: 'NL' } }, 'changes');
    expect(other.scrollTo).toBeNull();
    expect(textOf(other)).toContain('Netherlands');
  });
});

describe('masking and roles stay as they were', () => {
  it('never writes an IBAN or an e-mail address into an explanation', () => {
    const c = ctx();
    const secrets = books.partners.flatMap((p) => [p.iban, p.email]).filter((value) => value !== '');
    for (const group of groups) {
      const r = open(c, emptyMemory(group.id));
      for (const intent of ['changes', 'whyFirst', 'whySuggestion'] as const) {
        const text = textOf(ask(c, r.memory, intent));
        for (const secret of secrets.slice(0, 400)) expect(text.includes(secret)).toBe(false);
      }
    }
  });
});

// ---- Q24 (decisions #133, #134): a short answer, a visual, the full explanation in a closed fold ----------------------

/** The words a person sees without opening anything: every component outside a fold, an amount as two words. */
function visibleWords(reply: Reply): number {
  const all = components(reply.messages);
  const folded = new Set(all.filter((c) => c.component === 'Fold').flatMap((c) => c.children as string[]));
  const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
  let total = 0;
  for (const c of all) {
    if (folded.has(c.id) || c.component === 'Stack') continue;
    if (c.component === 'Text') total += words(String(c.text));
    if (c.component === 'Fold') total += words(String(c.label));
    if (c.component === 'Explanation') for (const p of c.paragraphs as ExplanationParagraph[]) for (const part of p.parts) total += 'text' in part ? words(part.text) : 2;
    if (c.component === 'Glance') {
      const g = c as unknown as { badge?: { label: string }; counts?: { label: string }[]; bars?: { label: string; text: string }[]; pairs?: { label: string; before: string; after: string }[]; links?: { label: string; links: { label: string }[] }; source?: { text: string } };
      total += words(g.badge?.label ?? '') + (g.counts ?? []).reduce((n, x) => n + words(x.label), 0) + (g.bars ?? []).reduce((n, x) => n + words(x.label) + 1, 0);
      total += (g.pairs ?? []).reduce((n, x) => n + words(`${x.label} ${x.before} ${x.after}`), 0) + words(g.links?.label ?? '') + (g.links?.links ?? []).reduce((n, x) => n + words(x.label), 0) + words(g.source?.text ?? '');
    }
  }
  return total;
}
const foldOf = (reply: Reply) => components(reply.messages).find((c) => c.component === 'Fold');
const foldText = (reply: Reply) => {
  const fold = foldOf(reply);
  if (!fold) return '';
  const inside = components(reply.messages).filter((c) => (fold.children as string[]).includes(c.id));
  return inside.flatMap((c) => (c.paragraphs as ExplanationParagraph[]).map(readText)).join('\n');
};

describe('every reply leads with a short answer (decision 133)', () => {
  it('"What changes" stays within the word budget outside its fold, for every question and every option', () => {
    const c = ctx();
    for (const group of groups) {
      const decision = books.decisionById.get(group.decisionIds[0])!;
      const r = open(c, emptyMemory(group.id));
      for (const option of [null, ...decision.options.map((o) => o.id)]) {
        const memory = option === null ? r.memory : respond(c, r.memory, action('choose', { option })).memory;
        const reply = ask(c, memory, 'changes');
        if (components(reply.messages).some((x) => x.component === 'Fold')) expect(visibleWords(reply), `${group.kind} ${option}`).toBeLessThanOrEqual(45);
      }
    }
  });

  it('puts the country answer in one short block and the five parts in the fold', () => {
    const { c, memory } = withCountry('NL');
    const reply = ask(c, memory, 'changes');
    expect(visibleWords(reply)).toBeLessThanOrEqual(45);
    expect(foldOf(reply)!.label).toBe(say('review.explain.more'));
    expect(foldOf(reply)!.open).toBeUndefined();
    const text = foldText(reply);
    for (const part of ['intra-community supply', "The data doesn't say whether they are a business customer", 'marked for rebooking', 'tax advisor']) expect(text).toContain(part);
    expect(readText(paragraphsOf(reply)[0])).toMatch(/^Sets the country to Netherlands and marks \d+ of \d+ invoices for rebooking\./);
    // The before and after, and the VAT as an amount that opens.
    const glance = components(reply.messages).find((x) => x.component === 'Glance')!;
    expect((glance.pairs as { before: string; after: string }[])[0]).toMatchObject({ before: 'unknown', after: 'Netherlands' });
    expect(amountsOf(reply).some((a) => a.label === say('review.explain.label.vat') && a.target)).toBe(true);
  });

  it('"Why is this first?": a short answer, four bars with their points from the profile, the model and labels in the fold', () => {
    const c = ctx();
    const group = firstOfKind('missingCountry');
    const question = group.questions[0];
    const reply = ask(c, open(c, emptyMemory(group.id)).memory, 'whyFirst');
    // The four bars and the links to what it unlocks are counted too, so this one gets a little more room.
    expect(visibleWords(reply)).toBeLessThanOrEqual(50);
    const glance = components(reply.messages).find((x) => x.component === 'Glance')!;
    const u = c.rules.urgency;
    const bars = glance.bars as { label: string; text: string; value: number; max: number }[];
    expect(bars.map((b) => b.label)).toEqual(['Consequence', 'Money at risk', 'Unblocks', 'Quick']);
    expect(bars.map((b) => b.max)).toEqual([u.maxPoints.consequence, u.maxPoints.moneyAtRisk, u.maxPoints.unblocks, u.maxPoints.quick]);
    expect(bars.map((b) => b.value)).toEqual([question.factors.consequence, question.factors.moneyAtRisk, question.factors.unblocks, question.factors.quick]);
    expect(bars[0].text).toBe(`${Math.round(question.factors.consequence)}/${u.maxPoints.consequence}`); // check-allow: rounds points, not money
    expect(glance.badge).toMatchObject({ label: say(`urgency.label.${question.label}`), tone: 'error' });
    expect(foldOf(reply)!.label).toBe(say('review.explain.first.more'));
    const text = foldText(reply);
    expect(text).toContain('Every question gets a score');
    expect(text).toContain(`Do now, ${u.labels.doNow} and above`);
    expect(text).toContain(`Can wait, below ${u.labels.next}`);
    expect(textOf(reply)).toContain(`Scores ${question.score} of 100`);
  });

  it('"Why this answer?": the answer, its source as one muted line, the alternatives and the confidence in the fold', () => {
    const c = ctx();
    for (const kind of ['missingCountry', 'possibleDuplicatePartner']) {
      const reply = ask(c, open(c, emptyMemory(firstOfKind(kind).id)).memory, 'whySuggestion');
      expect(visibleWords(reply), kind).toBeLessThanOrEqual(45);
      const glance = components(reply.messages).find((x) => x.component === 'Glance')!;
      expect((glance.source as { text: string }).text.length).toBeGreaterThan(0);
      expect(foldOf(reply), kind).toBeDefined();
    }
    const dup = ask(c, open(c, emptyMemory(firstOfKind('possibleDuplicatePartner').id)).memory, 'whySuggestion');
    expect(foldText(dup)).toContain('The other options are');
    expect(foldText(dup)).toContain('sure');
  });
});
