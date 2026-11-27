import { describe, expect, it } from 'vitest';
import { loadBooks, findWhileChecking, groupDecisions, decisionEffect } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import {
  GUIDE_STRING_KEYS,
  OPEN_RECEIVABLES_TARGET,
  acknowledge,
  answerChanged,
  answerWhy,
  classifyQuestion,
  fallbackTurn,
  focusGroup,
  groupParams,
  nextTurn,
} from '../../../src/domain/guide';
import type { GuideAction, GuideDecision, GuideInput, GuideText, GuideTurn, GuideView } from '../../../src/domain/guide';
import { createTranslator, loadProfile, resolvePriorityRules } from '../../../src/profile';
import { stepsFor } from '../../../src/app/views';
import { booksWith } from '../../domain/fixtures';

const ALL_VIEWS: GuideView[] = ['arrival', 'home', 'decisions', 'books', 'handover'];

let cached: Promise<{ books: Books; groups: DecisionGroup[] }> | undefined;
const real = () =>
  (cached ??= loadBooks().then((books) => ({ books, groups: groupDecisions(books, resolvePriorityRules(loadProfile('nordlicht'))) })));

async function inputWith(change: Partial<GuideInput> = {}): Promise<GuideInput> {
  const { books, groups } = await real();
  return {
    books,
    groups,
    findings: findWhileChecking(books),
    step: 2,
    completed: [0, 1, 2],
    decisions: {},
    signedOff: false,
    canDecide: true,
    steps: stepsFor('full'),
    canOpen: ALL_VIEWS,
    skipped: [],
    pending: null,
    ...change,
  };
}

/** Every message the turn can show, with nested messages, so a test can look at all keys and params. */
function textsOf(turn: GuideTurn): GuideText[] {
  const out: GuideText[] = [];
  const visit = (value: unknown) => {
    if (value && typeof value === 'object' && 'key' in value) {
      const message = value as GuideText;
      out.push(message);
      Object.values(message.params ?? {}).forEach(visit);
    }
  };
  [turn.lead, ...turn.lines, ...turn.tags, ...turn.amounts.map((a) => a.label), ...turn.options.map((o) => o.label)].forEach(visit);
  return out;
}

const decideAll = (decisions: Record<string, GuideDecision>, ids: string[], option = 'x') => {
  for (const id of ids) decisions[id] = { option, by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' };
};

describe('the script walks the onboarding on the real data', () => {
  it('goes from arrival to sign-off: arrival, what happened, every group in the domain order, a number, hand over', async () => {
    const { groups } = await real();
    expect(groups.length).toBe(11);
    const decisions: Record<string, GuideDecision> = {};
    const skipped: string[] = [];
    const kinds: string[] = [];
    const visited: string[] = [];
    let completed = [0];
    let step = 0;

    const turnNow = async () => nextTurn(await inputWith({ step, completed, decisions, skipped }));

    // Step 1: the books are arriving, then have arrived.
    let turn = await turnNow();
    kinds.push(turn.kind);
    expect(turn.id).toBe('arrival:watching');
    completed = [0, 1];
    step = 1;
    turn = await turnNow();
    kinds.push(turn.kind);
    expect(turn.id).toBe('arrival:arrived');
    expect(turn.options.map((o) => o.action)).toEqual([{ type: 'go', view: 'home' }]);

    // Step 2: what happened.
    step = 2;
    turn = await turnNow();
    kinds.push(turn.kind);
    expect(turn.kind).toBe('happened');
    // "Start with the first group" goes to the review screen, which is step 3.
    expect(turn.options[0].action).toEqual({ type: 'go', view: 'decisions', groupId: groups[0].id });
    step = 3;

    // Step 3: the groups, one at a time. A group the guide can answer is answered with its suggestion
    // (else the first option); a group that needs an answer one by one is left for later.
    for (let guard = 0; guard < 30; guard++) {
      turn = await turnNow();
      if (turn.kind !== 'group') break;
      kinds.push(turn.kind);
      visited.push(turn.groupId!);
      const choose = turn.options.find((o) => o.action.type === 'choose');
      if (choose) {
        const preview = nextTurn(await inputWith({ step, completed, decisions, skipped, pending: { groupId: turn.groupId!, option: (choose.action as { option: string }).option, value: (choose.action as { value?: string }).value } }));
        expect(preview.kind).toBe('confirm');
        const decide = preview.options.find((o) => o.action.type === 'decide')!.action as Extract<GuideAction, { type: 'decide' }>;
        decideAll(decisions, decide.decisionIds, decide.option);
      } else {
        skipped.push(turn.groupId!);
      }
    }
    // Every group was visited once, in the domain's order.
    expect(visited).toEqual(groups.map((g) => g.id));

    // Step 4: open a number.
    expect(turn.kind).toBe('trace');
    kinds.push(turn.kind);
    const open = turn.options.find((o) => o.action.type === 'lineage')!.action;
    expect(open).toEqual({ type: 'lineage', target: OPEN_RECEIVABLES_TARGET });
    completed = [0, 1, 2, 4];
    step = 4;

    // Step 5: hand over; what was left for later is named.
    turn = await turnNow();
    kinds.push(turn.kind);
    expect(turn.kind).toBe('handover');
    expect(turn.lines[0]).toMatchObject({ key: 'guide.handover.open' });
    expect(turn.options.some((o) => o.action.type === 'go' && o.action.view === 'handover')).toBe(true);
    expect(turn.options.some((o) => o.action.type === 'resume')).toBe(true);

    // Signed off.
    turn = nextTurn(await inputWith({ step: 5, completed: [0, 1, 2, 4, 5], decisions, skipped, signedOff: true }));
    kinds.push(turn.kind);
    expect(turn.kind).toBe('signedOff');

    expect(kinds[0]).toBe('arrival');
    expect(kinds.at(-1)).toBe('signedOff');
  });

  it('starts at the first group in the domain order, and the first ones are "Do now"', async () => {
    const { books, groups } = await real();
    const turn = nextTurn(await inputWith({ step: 3 }));
    expect(turn.kind).toBe('group');
    expect(turn.groupId).toBe(groups[0].id);
    expect(groups[0].label).toBe('doNow');
    expect(turn.tags[0]).toEqual({ key: 'urgency.label.doNow' });
    // The title names the partner: the guide fills the same values the screens do.
    const params = groupParams(books, groups[0]);
    expect(typeof params.partner).toBe('string');
    expect(turn.lead).toEqual({ key: 'guide.group.lead', params: { title: { key: groups[0].titleKey, params } } });
    // The why is on the screen; the guide says what to do with the question, and shows no figure.
    // The first question is a missing country, and the partner's VAT id names it: the guide suggests it, with its source.
    expect(turn.lines.map((line) => ('key' in line ? line.key : ''))).toEqual(['guide.suggest.vatPrefix', 'guide.source.vatId']);
    expect(turn.amounts).toEqual([]);
  });

  it('says what to do next, not what the screen already says: no counts, no figures', async () => {
    const arrived = nextTurn(await inputWith({ step: 1, completed: [0, 1] }));
    expect(arrived.lead).toEqual({ key: 'guide.arrival.lead' });
    expect(arrived.lines).toEqual([]);
    const happened = nextTurn(await inputWith({ step: 2, completed: [0, 1] }));
    expect(happened.kind).toBe('happened');
    expect(happened.lead).toEqual({ key: 'guide.happened.questions' });
    expect(happened.lines).toEqual([]);
    expect(happened.amounts).toEqual([]);
  });

  it('moves to the next group when the first is answered, and back when the answer is taken back', async () => {
    const { groups } = await real();
    const decisions: Record<string, GuideDecision> = {};
    decideAll(decisions, groups[0].decisionIds);
    expect(nextTurn(await inputWith({ step: 3, decisions })).groupId).toBe(groups[1].id);
    expect(nextTurn(await inputWith({ step: 3 })).groupId).toBe(groups[0].id);
  });

  it('leaves a group for later and comes back to it when resumed', async () => {
    const { groups } = await real();
    expect(nextTurn(await inputWith({ step: 3, skipped: [groups[0].id] })).groupId).toBe(groups[1].id);
    expect(focusGroup(await inputWith({ skipped: [] }))?.id).toBe(groups[0].id);
  });
});

describe('answers go through the same options as the screens', () => {
  it('offers the engine\'s options with the suggestion marked, and shows the effect before it decides', async () => {
    const { books, groups } = await real();
    const overpayment = groups.find((g) => g.kind === 'overpayment')!;
    const others = groups.filter((g) => g.rank < overpayment.rank);
    const decisions: Record<string, GuideDecision> = {};
    for (const g of others) decideAll(decisions, g.decisionIds);
    const turn = nextTurn(await inputWith({ step: 3, decisions }));
    expect(turn.groupId).toBe(overpayment.id);
    const choices = turn.options.filter((o) => o.action.type === 'choose');
    const first = books.decisionById.get(overpayment.decisionIds[0])!;
    expect(choices.map((o) => (o.label as { raw: string }).raw)).toEqual(first.options.map((o) => o.label));
    const suggested = choices.filter((o) => o.suggested);
    expect(suggested).toHaveLength(1);
    expect(suggested[0].action).toMatchObject({ option: overpayment.suggestedOption });

    const confirm = nextTurn(await inputWith({ step: 3, decisions, pending: { groupId: overpayment.id, option: 'keep_as_credit' } }));
    expect(confirm.kind).toBe('confirm');
    // The effect line is the domain's own, for every question the answer covers.
    const effect = decisionEffect(books, overpayment.decisionIds[0], 'keep_as_credit');
    expect(confirm.lines[0]).toEqual({ key: 'guide.effect.count', params: { count: 18, effect: { key: effect.summaryKey, params: effect.params } } });
    expect(confirm.options.map((o) => o.action.type)).toEqual(['decide', 'cancel']);
    expect(confirm.options[0].action).toEqual({ type: 'decide', groupId: overpayment.id, decisionIds: overpayment.decisionIds, option: 'keep_as_credit' });
  });

  it('shows what changes before it decides for a single question, with before and after as figures', async () => {
    const { books, groups } = await real();
    const classification = groups.find((g) => g.kind === 'uncertainClassification')!;
    const others = groups.filter((g) => g.rank < classification.rank);
    const decisions: Record<string, GuideDecision> = {};
    for (const g of others) decideAll(decisions, g.decisionIds);
    // A group of questions: no before and after rows (they differ per invoice), but each distinct effect is a line.
    const confirm = nextTurn(await inputWith({ step: 3, decisions, pending: { groupId: classification.id, option: '6300' } }));
    expect(confirm.kind).toBe('confirm');
    expect(confirm.amounts).toEqual([]);
    const counted = confirm.lines.filter((l): l is GuideText => 'key' in l && l.key === 'guide.effect.count');
    expect(counted.reduce((sum, l) => sum + (l.params!.count as number), 0) + confirm.lines.filter((l) => 'key' in l && l.key.startsWith('effect.')).length).toBe(classification.count);
    expect(books.decisionById.has(classification.decisionIds[0])).toBe(true);
  });

  it('never offers a decision to a role that can\'t decide', async () => {
    const turns = [
      nextTurn(await inputWith({ step: 3, canDecide: false, steps: stepsFor('books'), canOpen: ALL_VIEWS })),
      nextTurn(await inputWith({ step: 4, completed: [0, 1, 2, 4], canDecide: false, steps: stepsFor('books') })),
    ];
    for (const turn of turns) {
      expect(turn.options.some((o) => ['choose', 'decide', 'undo', 'skip', 'resume'].includes(o.action.type))).toBe(false);
    }
    const { groups } = await real();
    const why = answerWhy(await inputWith({ canDecide: false }), groups[0].id);
    expect(why.options.some((o) => o.action.type === 'decide')).toBe(false);
  });

  it('walks the tax advisor through arrive, check and trace, and tells them what waits for the finance lead', async () => {
    const base = { canDecide: false, steps: stepsFor('books') } as const;
    expect(nextTurn(await inputWith({ ...base, step: 1, completed: [0, 1] })).kind).toBe('arrival');
    const happened = nextTurn(await inputWith({ ...base, step: 2, completed: [0, 1] }));
    expect(happened.kind).toBe('happened');
    expect(happened.options[0].action).toEqual({ type: 'go', view: 'books' });
    expect(nextTurn(await inputWith({ ...base, step: 2, completed: [0, 1, 2] })).kind).toBe('trace');
    const done = nextTurn(await inputWith({ ...base, step: 4, completed: [0, 1, 2, 4] }));
    expect(done.kind).toBe('done');
    expect(done.lines[0]).toEqual({ key: 'guide.done.waiting', params: { count: 168 } });
  });

  it('gives the managing director one turn and nothing to decide', async () => {
    const base = { canDecide: false, steps: stepsFor('overview'), canOpen: ['home'] as GuideView[] };
    const done = nextTurn(await inputWith({ ...base, step: 2, completed: [0, 2] }));
    expect(done.kind).toBe('done');
    expect(done.options.every((o) => o.action.type === 'go' && o.action.view === 'home')).toBe(true);
  });
});

describe('every number is an Amount, never text', () => {
  async function allTurns(): Promise<GuideTurn[]> {
    const { groups } = await real();
    const turns: GuideTurn[] = [];
    const decisions: Record<string, GuideDecision> = {};
    const add = async (change: Partial<GuideInput>) => turns.push(nextTurn(await inputWith(change)));
    await add({ step: 0, completed: [0] });
    await add({ step: 1, completed: [0, 1] });
    await add({ step: 2, completed: [0, 1] });
    for (const g of groups) {
      await add({ step: 3, decisions: { ...decisions }, skipped: groups.filter((s) => s.rank < g.rank).map((s) => s.id) });
      const option = (await real()).books.decisionById.get(g.decisionIds[0])!.options[0].id;
      turns.push(nextTurn(await inputWith({ step: 3, decisions: { ...decisions }, skipped: groups.filter((s) => s.rank < g.rank).map((s) => s.id), pending: { groupId: g.id, option } })));
      turns.push(answerWhy(await inputWith({ step: 3 }), g.id));
    }
    for (const g of groups) decideAll(decisions, g.decisionIds);
    await add({ step: 3, decisions: { ...decisions } });
    await add({ step: 4, completed: [0, 1, 2, 4], decisions: { ...decisions } });
    turns.push(answerChanged(await inputWith({ decisions })), answerChanged(await inputWith()), fallbackTurn(await inputWith({ decisions })), acknowledge(['D1']));
    return turns;
  }

  it('keeps money out of every message: no amount, cents or currency parameter, no figure in a sentence', async () => {
    const turns = await allTurns();
    expect(turns.length).toBeGreaterThan(30);
    for (const turn of turns) {
      for (const message of textsOf(turn)) {
        for (const name of Object.keys(message.params ?? {})) {
          expect(['amount', 'cents', 'currency', 'total', 'sum', 'money'], `${message.key} has a "${name}" param`).not.toContain(name);
        }
        // A string value never looks like a formatted amount (digits with a decimal part, or a currency sign).
        for (const value of Object.values(message.params ?? {})) {
          if (typeof value === 'string') expect(value, message.key).not.toMatch(/\d+[.,]\d{2}\b|[€$£]/);
        }
      }
      // Lines of the engine's own words carry no digit at all.
      for (const line of turn.lines) if ('raw' in line) expect(line.raw).not.toMatch(/\d/);
    }
  });

  it('keeps the trace message free of figures: the screen has them, and the lineage opens from the button', async () => {
    const { books } = await real();
    const trace = nextTurn(await inputWith({ step: 4, completed: [0, 1, 2], decisions: Object.fromEntries(books.decisions.map((d) => [d.id, { option: 'x', by: 'finance_lead', at: 'a' }])) }));
    expect(trace.kind).toBe('trace');
    expect(trace.amounts).toEqual([]);
    expect(trace.options[0].action).toEqual({ type: 'lineage', target: OPEN_RECEIVABLES_TARGET });
  });

  it('shows an unknown amount as unknown with the reason, not as zero', async () => {
    const { groups } = await real();
    const housekeeping = groups.find((g) => g.kind === 'possibleDuplicatePartner')!;
    expect(housekeeping.moneyAtStake.cents).toBeNull();
    const atRisk = answerWhy(await inputWith(), housekeeping.id).amounts.find((a) => a.id === 'atRisk')!;
    expect(atRisk).toMatchObject({ cents: null, state: 'unknown', target: null });
    expect(atRisk.stateKey).toBeTruthy();
  });
});

describe('"why?" answers from the data', () => {
  it('explains the first group from its copy, its reasons and the money at risk as an Amount', async () => {
    const { books, groups } = await real();
    const first = groups[0];
    const why = answerWhy(await inputWith(), first.id);
    expect(why.kind).toBe('answer');
    // The group's own sentence leads, with the partner's name filled in.
    expect(why.lead).toEqual({ key: first.whyKey, params: groupParams(books, first) });
    const top = first.questions[0];
    // The reasons are the domain's, minus the one that carries a figure.
    const reasonKeys = top.reasons.map((r) => r.key).filter((k) => k !== 'urgency.reason.moneyAtRisk');
    expect(why.lines.filter((l): l is GuideText => 'key' in l && l.key.startsWith('urgency.reason.')).map((l) => l.key)).toEqual(reasonKeys);
    const atRisk = why.amounts.find((a) => a.id === 'atRisk')!;
    expect(atRisk.cents).toBe(top.moneyAtRisk!.cents);
    expect(atRisk.cents).toBeGreaterThan(0);
    expect(why.options[0].action).toEqual({ type: 'go', view: 'decisions', groupId: first.id });
  });

  it('leaves the evidence to the screen: no engine note and no invoices in the answer', async () => {
    const { groups } = await real();
    for (const group of groups) {
      const why = answerWhy(await inputWith(), group.id);
      expect(why.lines.some((l) => 'raw' in l)).toBe(false);
      expect(why.amounts.filter((a) => a.id !== 'atRisk')).toEqual([]);
    }
  });

  it('uses the group the guide is on when none is named, and says so when nothing is open', async () => {
    const { groups } = await real();
    expect(answerWhy(await inputWith({ step: 3, skipped: [groups[0].id] })).groupId).toBe(groups[1].id);
    const decisions: Record<string, GuideDecision> = {};
    for (const g of groups) decideAll(decisions, g.decisionIds);
    expect(answerWhy(await inputWith({ decisions })).groupId).toBe(groups[0].id);
    expect(answerWhy({ ...(await inputWith()), groups: [] }).lead).toEqual({ key: 'guide.why.nothing' });
  });

  it('recognises "why" and "what changed" in free text and nothing else', () => {
    const keywords = { why: ['why', 'reason'], changed: ['changed', 'change'] };
    expect(classifyQuestion('Why is Tax first?', keywords)).toBe('why');
    expect(classifyQuestion('What changed after my last answer?', keywords)).toBe('changed');
    expect(classifyQuestion('what is the reason', keywords)).toBe('why');
    expect(classifyQuestion('Approve everything', keywords)).toBeNull();
  });
});

describe('"what changed?" answers from the effect of the last answer', () => {
  it('says nothing changed before any answer', async () => {
    expect(answerChanged(await inputWith()).lead).toEqual({ key: 'guide.changed.none' });
  });

  it('names the last answer, its effect from the domain, and what is still open', async () => {
    const { books, groups } = await real();
    const first = groups[0];
    const decisions: Record<string, GuideDecision> = {};
    decisions[first.decisionIds[0]] = { option: 'DE', by: 'finance_lead', at: '2026-11-26T10:00:00.000Z', groupId: first.id };
    const turn = answerChanged(await inputWith({ decisions }));
    const effect = decisionEffect(books, first.decisionIds[0], 'DE');
    expect(turn.lead).toEqual({ key: 'guide.changed.lead.one', params: { option: 'Germany', count: 1 } });
    expect(turn.lines[0]).toEqual({ key: effect.summaryKey, params: effect.params });
    expect(turn.options[0].action).toEqual({ type: 'undo', decisionIds: [first.decisionIds[0]] });
  });

  it('takes the latest answer, and offers no undo after sign-off', async () => {
    const { groups } = await real();
    const decisions: Record<string, GuideDecision> = {
      [groups[0].decisionIds[0]]: { option: 'DE', by: 'finance_lead', at: '2026-11-26T10:00:00.000Z' },
      [groups[1].decisionIds[0]]: { option: 'ask_customer', by: 'finance_lead', at: '2026-11-26T10:05:00.000Z' },
    };
    const turn = answerChanged(await inputWith({ decisions, signedOff: true }));
    expect(turn.lead).toMatchObject({ params: { option: 'Ask the customer' } });
    expect(turn.options).toEqual([]);
  });
});

describe('books with nothing to ask', () => {
  it('says so plainly, and goes on to a number and the hand-over', async () => {
    const empty = await booksWith((data) => {
      data.decisions = [];
    });
    const input = (change: Partial<GuideInput>): GuideInput => ({
      books: empty,
      groups: groupDecisions(empty, resolvePriorityRules(loadProfile('nordlicht'))),
      findings: [],
      step: 1,
      completed: [0, 1],
      decisions: {},
      signedOff: false,
      canDecide: true,
      steps: stepsFor('full'),
      canOpen: ALL_VIEWS,
      skipped: [],
      pending: null,
      ...change,
    });
    expect(input({}).groups).toEqual([]);
    expect(nextTurn(input({ step: 2 })).lead).toEqual({ key: 'guide.happened.noQuestions' });
    expect(nextTurn(input({ step: 3, completed: [0, 1, 2] })).kind).toBe('trace');
    const handover = nextTurn(input({ step: 4, completed: [0, 1, 2, 4] }));
    expect(handover.lines[0]).toMatchObject({ key: 'guide.handover.ready' });
    expect(answerWhy(input({})).lead).toEqual({ key: 'guide.why.nothing' });
  });
});

describe('no message shows an unfilled placeholder', () => {
  it('fills every value of every message of the walk, for both customers', async () => {
    const { groups } = await real();
    const turns: GuideTurn[] = [];
    for (const g of groups) {
      const decisionOption = (await real()).books.decisionById.get(g.decisionIds[0])!.options[0].id;
      const skipped = groups.filter((s) => s.rank < g.rank).map((s) => s.id);
      turns.push(nextTurn(await inputWith({ step: 3, skipped })));
      turns.push(nextTurn(await inputWith({ step: 3, skipped, pending: { groupId: g.id, option: decisionOption } })));
      turns.push(answerWhy(await inputWith({ step: 3 }), g.id));
    }
    for (const step of [0, 1, 2, 4, 5]) turns.push(nextTurn(await inputWith({ step, completed: [0, 1, 2, 4] })));
    turns.push(answerChanged(await inputWith()), fallbackTurn(await inputWith()), acknowledge(['D1']));
    expect(turns.length).toBeGreaterThan(30);
    const say = (t: (key: string, params?: Record<string, string | number>) => string, message: GuideText): string => {
      const params: Record<string, string | number> = {};
      for (const [name, value] of Object.entries(message.params ?? {})) params[name] = typeof value === 'object' ? say(t, value) : value;
      return t(message.key, params);
    };
    for (const id of ['nordlicht', 'example-saas']) {
      const { t } = createTranslator(loadProfile(id), { dev: false });
      for (const turn of turns) {
        for (const message of textsOf(turn)) {
          const text = say(t, message);
          expect(text, `${id}: ${message.key}`).not.toMatch(/\{[\w.]+\}/);
        }
      }
    }
  });
});

describe('the copy the script needs', () => {
  it('has every key in every real customer\'s profile, and the script emits no key that isn\'t listed', async () => {
    const { groups } = await real();
    const turns: GuideTurn[] = [];
    for (const input of [
      await inputWith({ step: 0, completed: [0] }),
      await inputWith({ step: 1, completed: [0, 1] }),
      await inputWith({ step: 2, completed: [0, 1] }),
      await inputWith({ step: 3, pending: { groupId: groups[0].id, option: 'DE' } }),
      await inputWith({ step: 3 }),
      await inputWith({ step: 4, completed: [0, 1, 2], decisions: Object.fromEntries(groups.flatMap((g) => g.decisionIds).map((id) => [id, { option: 'x', by: 'a', at: 'a' }])) }),
      await inputWith({ step: 4, completed: [0, 1, 2, 4], canDecide: false, steps: stepsFor('books') }),
      await inputWith({ signedOff: true }),
    ]) {
      turns.push(nextTurn(input), answerWhy(input), answerChanged(input), fallbackTurn(input));
    }
    turns.push(acknowledge(['D1']));
    const used = new Set(turns.flatMap(textsOf).map((m) => m.key).filter((k) => k.startsWith('guide.')));
    for (const key of used) expect(GUIDE_STRING_KEYS, key).toContain(key);
    for (const id of ['nordlicht', 'example-saas']) {
      const { strings } = loadProfile(id);
      for (const key of GUIDE_STRING_KEYS) expect(strings.en[key], `${id}: ${key}`).toBeTruthy();
    }
  });
});
