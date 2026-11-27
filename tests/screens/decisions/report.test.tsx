// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { decisionEffect, groupDecisions, vatImpact } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { formatMoney } from '../../../src/data/money';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
import { riskOf } from '../../../src/screens/decisions/focus';
import { buildReport } from '../../../src/screens/decisions/report';
import type { AppState } from '../../../src/app/state';
import { wordCount } from '../content/words';
import { loadBooksOnce } from '../../app/helpers';
import { copy, groupHash, renderDecisions } from './helpers';

let books: Books;
let groups: DecisionGroup[];
const profile = loadProfile('nordlicht');
beforeAll(async () => {
  books = await loadBooksOnce();
  groups = groupDecisions(books, resolvePriorityRules(profile));
});
afterEach(cleanup);

const AT = '2026-11-25T09:30:00.000Z';
type Decisions = AppState['decisions'];
const byKind = (kind: string) => groups.find((g) => g.kind === kind)!;
const titleOf = (g: DecisionGroup) => copy(`review.question.${g.kind}`, { partner: books.partnerById.get(String(g.params.partnerId ?? ''))?.name ?? '', description: String(g.params.description ?? ''), count: g.count });

/** An answer for a question, with the kind of answer the test is about: the VAT ones first, then the rest. */
function answerFor(group: DecisionGroup, id: string): { option: string; value?: string } {
  const decision = books.decisionById.get(id)!;
  switch (group.kind) {
    case 'missingCountry':
      return { option: 'DE' };
    case 'zeroRatedNoVatId':
      return { option: 'enter', value: 'XX000000000' };
    case 'malformedVatIdDomestic':
      return { option: 'ask_customer' };
    case 'uncertainClassification': {
      // Move every invoice to an account other than its own, so some of the answers have a VAT treatment the data can't tell.
      const invoice = books.invoiceById.get(decision.references.find((r) => r.invoice)!.invoice!)!;
      return { option: decision.options.find((o) => o.id !== invoice.classification.account)!.id };
    }
    default:
      return { option: decision.options[0].id };
  }
}

/** Every question of the given groups answered by the finance lead. */
function answered(which: DecisionGroup[]): Decisions {
  const out: Decisions = {};
  for (const group of which) {
    for (const id of group.decisionIds) {
      const { option, value } = answerFor(group, id);
      out[id] = { option, by: 'finance_lead', at: AT, ...(value ? { value } : {}) };
    }
  }
  return out;
}

const report = (decisions: Decisions = {}) => renderDecisions({ role: 'tax_advisor', state: { decisions } });
const rowsOf = (region: HTMLElement) => Array.from(region.querySelectorAll('.ds-record__row')) as HTMLElement[];

describe('before sign-off', () => {
  it('says the books are still being reviewed, with the progress, and nothing else from the list', async () => {
    const some = groups.slice(0, 3);
    const decisions = answered(some);
    const done = Object.keys(decisions).length;
    renderDecisions({ role: 'tax_advisor', state: { signedOff: null, decisions } });
    expect(await screen.findByText(copy('record.pending.title', { role: copy('role.finance_lead.name').toLowerCase() }))).toBeTruthy();
    expect(screen.getByText(copy('record.pending.progress', { decided: done, total: 168 }))).toBeTruthy();
    const text = document.body.textContent!;
    // No group, no money, no decision, no way in.
    for (const group of groups) expect(text).not.toContain(titleOf(group));
    expect(document.querySelector('.ds-record')).toBeNull();
    expect(document.querySelector('.ds-amount')).toBeNull();
    expect(document.querySelector('.ds-record__row')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps a group address from opening the detail', async () => {
    renderDecisions({ role: 'tax_advisor', hash: groupHash(groups[0].id), state: { signedOff: null } });
    expect(await screen.findByText(/still being reviewed/)).toBeTruthy();
    expect(document.body.textContent).not.toContain(titleOf(groups[0]));
  });
});

describe('the report after sign-off', () => {
  it('opens with who signed off and when, how many questions were decided, whether the books balance and the findings', async () => {
    const decisions = answered(groups.slice(0, 2));
    report(decisions);
    await screen.findByRole('heading', { level: 1, name: copy('record.title', { company: profile.displayName ?? '' }) });
    const facts = within(screen.getByRole('list', { name: copy('record.title', { company: profile.displayName ?? '' }) })).getAllByRole('listitem').map((li) => li.textContent);
    expect(facts[0]).toContain(copy('role.finance_lead.name').toLowerCase());
    expect(facts[1]).toBe(copy('record.summary.decided', { decided: Object.keys(decisions).length, total: 168 }));
    expect(facts[2]).toBe(copy(books.summary.balance_check.balanced ? 'record.summary.balanced' : 'record.summary.unbalanced'));
    expect(facts).toHaveLength(4);
  });

  it('lists exactly the open groups under "Left open at sign-off", first, with their money as a provisional amount', async () => {
    const kept = [byKind('overpayment'), byKind('missingCountry'), byKind('roundingDifference')];
    const decisions = answered(groups.filter((g) => !kept.includes(g)));
    // One group is only partly answered: it stays on the list with what is left.
    const partly = byKind('unmatchedReceipt');
    for (const id of partly.decisionIds.slice(5)) delete decisions[id];
    const open = [...kept, partly];
    report(decisions);

    const warning = await screen.findByRole('alert');
    const openCount = open.reduce((n, g) => n + (g === partly ? g.count - 5 : g.count), 0);
    expect(warning.textContent).toContain(copy('record.open.title', { count: openCount }));
    // First on the page, ahead of every other section.
    const sections = Array.from(document.querySelectorAll('.ds-record > *'));
    expect(sections.indexOf(warning)).toBe(1);

    const rows = rowsOf(warning);
    expect(rows).toHaveLength(open.length);
    for (const group of groups) {
      const row = rows.find((r) => r.textContent!.includes(titleOf(group)));
      expect(Boolean(row), group.kind).toBe(open.includes(group));
    }
    for (const group of open) {
      const row = rows.find((r) => r.textContent!.includes(titleOf(group)))!;
      const risk = riskOf(group, decisions);
      expect(row.textContent).toContain(copy(`record.open.reason.${group.kind}`));
      if (risk.kind === 'amount') {
        expect(row.textContent).toContain(formatMoney(risk.amount.cents, risk.amount.currency, profile.locale));
        const amount = row.querySelector('.ds-amount')!;
        expect(amount.className).toContain('ds-amount--provisional');
        expect(amount.textContent).toContain(copy('decisions.amount.provisional'));
      }
      expect(within(row).getByRole('button', { name: copy('record.show.label', { title: titleOf(group) }) })).toBeTruthy();
    }
  });

  it('has no "Left open" box when nothing is open', async () => {
    report(answered(groups));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.body.textContent).not.toContain(copy('record.open.title', { count: 0 }));
  });

  it('opens the money at risk of a single record in its lineage', async () => {
    const group = byKind('missingCountry');
    report(answered(groups.filter((g) => g !== group)));
    const row = rowsOf(await screen.findByRole('alert'))[0];
    const button = row.querySelector('button.ds-amount')!;
    fireEvent.click(button);
    expect(document.body.textContent).toBeTruthy();
    expect(button.getAttribute('aria-label')).toContain(copy('record.open.atRisk'));
  });

  it('opens the read-only detail of a left-open group with "Show", under a question title', async () => {
    const group = byKind('overpayment');
    report(answered(groups.filter((g) => g !== group)));
    const warning = await screen.findByRole('alert');
    fireEvent.click(within(warning).getByRole('button', { name: copy('record.show.label', { title: titleOf(group) }) }));
    expect(await screen.findByRole('heading', { level: 1, name: titleOf(group) })).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(document.querySelectorAll('.ds-button--cta')).toHaveLength(0);
  });
});

describe('the decisions that change VAT', () => {
  /** What the data says changes VAT, read independently of the report: the effect of each answer. */
  function expectedVatIds(decisions: Decisions): string[] {
    return Object.entries(decisions)
      .filter(([id, record]) => {
        const effect = decisionEffect(books, id, record.option, record.value ? { recordId: record.value } : {});
        return effect.unknownKeys.includes('effect.unknown.vatTreatment') || effect.unknownKeys.includes('effect.unknown.vatIdValidation') || effect.summaryKey.startsWith('effect.missingCountry.') || effect.summaryKey === 'effect.malformedVatId.enter';
      })
      .map(([id]) => id)
      .sort();
  }

  it('holds exactly the decisions whose effect changes VAT, derived from the effect and not from ids', () => {
    const decisions = answered(groups);
    const found = buildReport(books, groups, decisions, new Set()).vat.flatMap((row) => row.ids).sort();
    expect(found).toEqual(expectedVatIds(decisions));
    // The test is looking at something: the country, the VAT id and some of the accounts, but not the payments or the rounding.
    expect(found).toContain(byKind('missingCountry').decisionIds[0]);
    expect(found).toContain(byKind('zeroRatedNoVatId').decisionIds[0]);
    expect(found).not.toContain(byKind('malformedVatIdDomestic').decisionIds[0]);
    for (const kind of ['unmatchedReceipt', 'overpayment', 'roundingDifference', 'possibleDuplicatePartner', 'unexplainedRefund']) {
      for (const id of byKind(kind).decisionIds) expect(found, kind).not.toContain(id);
    }
  });

  it('follows the answer, not the question: the same question changes VAT with one answer and not with another', () => {
    const [id] = byKind('missingCountry').decisionIds;
    const at = (option: string) => buildReport(books, groups, { [id]: { option, by: 'finance_lead', at: AT } }, new Set());
    expect(at('DE').vatCount).toBe(1);
    expect(at('other').vatCount).toBe(1);
    const [vatId] = byKind('malformedVatIdDomestic').decisionIds;
    expect(buildReport(books, groups, { [vatId]: { option: 'ask_customer', by: 'finance_lead', at: AT } }, new Set()).vatCount).toBe(0);
    expect(buildReport(books, groups, { [vatId]: { option: 'enter', value: 'XX1', by: 'finance_lead', at: AT } }, new Set()).vatCount).toBe(1);
  });

  it('shows the subject, the result in accounting terms, the money affected and who and when', async () => {
    const group = byKind('missingCountry');
    const decisions = answered([group]);
    report(decisions);
    const region = await screen.findByRole('region', { name: copy('record.vat.title', { count: 1 }) });
    const [row] = rowsOf(region);
    const partner = books.partnerById.get(String(group.params.partnerId))!;
    expect(row.textContent).toContain(partner.name);
    expect(row.textContent).toMatch(/Set to DE · domestic supply/);
    expect(row.textContent).toContain(copy('role.finance_lead.name'));
    const money = group.questions[0].moneyAtRisk;
    if (money) expect(row.textContent).toContain(formatMoney(money.cents, money.currency, profile.locale));
    expect(within(row).getByRole('button', { name: copy('record.show.label', { title: titleOf(group) }) })).toBeTruthy();
  });

  it('counts the decisions in the heading, one row for each answer', async () => {
    const decisions = answered(groups);
    const { vat, vatCount } = buildReport(books, groups, decisions, new Set());
    report(decisions);
    const region = await screen.findByRole('region', { name: copy('record.vat.title', { count: vatCount }) });
    expect(rowsOf(region)).toHaveLength(vat.length);
    expect(vatCount).toBeGreaterThan(0);
  });

  it('marks a figure provisional while a tax question about the same invoices is still open', async () => {
    const group = byKind('missingCountry');
    const partnerId = String(group.params.partnerId);
    const taxInvoices = new Set((books.invoicesByPartner.get(partnerId) ?? []).map((i) => i.id));
    const decisions = answered([group]);
    expect(buildReport(books, groups, decisions, new Set()).vat[0].provisional).toBe(false);
    expect(buildReport(books, groups, decisions, taxInvoices).vat[0].provisional).toBe(true);
  });

  it('is in the unit tests of the rule: a country or a VAT id changes VAT, a payment or a rounding does not', () => {
    const impact = (id: string, option: string) => vatImpact(books, decisionEffect(books, id, option));
    expect(impact(byKind('missingCountry').decisionIds[0], 'DE')).toBe('treatment');
    expect(impact(byKind('zeroRatedNoVatId').decisionIds[0], 'enter')).toBe('treatment');
    expect(impact(byKind('zeroRatedNoVatId').decisionIds[0], 'ask_customer')).toBeNull();
    expect(impact(byKind('unmatchedReceipt').decisionIds[0], 'leave_open')).toBeNull();
    expect(impact(byKind('overpayment').decisionIds[0], 'keep_as_credit')).toBeNull();
    expect(impact(byKind('roundingDifference').decisionIds[0], 'use_net_plus_vat')).toBeNull();
    expect(impact(byKind('possibleDuplicatePartner').decisionIds[0], 'merge')).toBeNull();
  });
});

describe('the other decisions', () => {
  it('count per category, and with the VAT decisions add up to the decided total', async () => {
    const decisions = answered(groups.filter((g) => g.kind !== 'overpayment'));
    const built = buildReport(books, groups, decisions, new Set());
    expect(built.decided).toBe(Object.keys(decisions).length);
    expect(built.vatCount + built.otherCount).toBe(built.decided);
    expect(built.other.reduce((n, c) => n + c.count, 0)).toBe(built.otherCount);

    report(decisions);
    const region = await screen.findByRole('region', { name: copy('record.other.title', { count: built.otherCount }) });
    const shown = within(region).getAllByRole('listitem').map((li) => li.textContent!);
    expect(shown).toHaveLength(built.other.length);
    for (const category of built.other) expect(shown.some((text) => text.includes(copy(`record.category.${category.tier}`)) && text.endsWith(String(category.count)))).toBe(true);
    // The categories of the brief are there: bookings, payments, rounding, housekeeping.
    const names = built.other.map((c) => copy(`record.category.${c.tier}`));
    expect(names).toEqual(expect.arrayContaining(['Bookings', 'Payments', 'Rounding', 'Housekeeping']));
  });

  it('opens the full read-only list with "Show all", without the open section, and comes back', async () => {
    const decisions = answered(groups.filter((g) => g.kind !== 'overpayment'));
    report(decisions);
    fireEvent.click(await screen.findByRole('button', { name: copy('record.other.showAll') }));
    await screen.findByRole('heading', { level: 1, name: copy('shell.nav.record') });
    expect(document.body.textContent).not.toContain(copy('decisions.record.section.open', { role: copy('role.finance_lead.name').toLowerCase() }));
    expect(document.querySelectorAll('.ds-decisions__item')).toHaveLength(groups.length - 1);
    expect(document.querySelectorAll('.ds-button--cta')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: copy('record.all.back') }));
    await screen.findByRole('heading', { level: 1, name: copy('record.title', { company: profile.displayName ?? '' }) });
  });

  it('lists a partly decided group in the full list, marked as partly decided', async () => {
    const group = byKind('unmatchedReceipt');
    const decisions: Decisions = Object.fromEntries(group.decisionIds.slice(0, 2).map((id) => [id, { option: 'leave_open', by: 'finance_lead', at: AT }]));
    report(decisions);
    fireEvent.click(await screen.findByRole('button', { name: copy('record.other.showAll') }));
    await waitFor(() => expect(document.querySelectorAll('.ds-decisions__item')).toHaveLength(1));
    expect(document.body.textContent).toContain(copy('decisions.record.badge.partly'));
  });
});

describe('what the tax advisor may not see', () => {
  it('shows no bank or contact detail anywhere in the report, the detail or the full list', async () => {
    const decisions = answered(groups);
    const secrets = [...books.partners.flatMap((p) => [p.iban, p.email]), ...books.bankTransactions.map((t) => t.counterparty_iban)].filter((value): value is string => typeof value === 'string' && value !== '');
    expect(secrets.length).toBeGreaterThan(10);
    const check = () => {
      const text = document.body.textContent!;
      for (const secret of secrets) expect(text).not.toContain(secret);
      expect(text).not.toMatch(/[A-Z]{2}\d{2}[A-Z0-9]{10,}/);
      expect(text).not.toMatch(/\S+@\S+\.\S+/);
    };
    report(decisions);
    await screen.findByRole('heading', { level: 1 });
    check();
    fireEvent.click(document.querySelector('.ds-record__row button:not(.ds-amount)')!);
    await waitFor(() => expect(document.querySelector('.ds-record')).toBeNull());
    check();
    cleanup();
    report(decisions);
    fireEvent.click(await screen.findByRole('button', { name: copy('record.other.showAll') }));
    await screen.findByRole('button', { name: copy('record.all.back') });
    check();
  });
});

describe('the words', () => {
  it('have a reason for every kind of group, in both customers, with no placeholder left over', async () => {
    for (const customer of ['nordlicht', 'example-saas']) {
      const strings = loadProfile(customer).strings.en;
      for (const group of groups) expect(strings[`record.open.reason.${group.kind}`], `${customer} ${group.kind}`).toBeTruthy();
      expect(strings['record.open.reason.generic']).toBeTruthy();
      for (const key of Object.keys(strings).filter((k) => k.startsWith('record.') || k.startsWith('handover.confirm.invite') || k.startsWith('handover.signoff.done.invited'))) {
        expect(strings[key], `${customer} ${key}`).not.toMatch(/—|–/);
      }
    }
  });

  it('renders every screen of the report for both customers without a missing string or placeholder', async () => {
    const decisions = answered(groups.filter((g) => g.kind !== 'roundingDifference' && g.kind !== 'missingCountry'));
    for (const customer of ['nordlicht', 'example-saas']) {
      for (const hash of ['#/decisions', ...groups.map((g) => groupHash(g.id))]) {
        renderDecisions({ customer, role: 'tax_advisor', hash, state: { decisions } });
        await screen.findByRole('heading', { level: 1 });
        const text = document.body.textContent!;
        expect(text.match(/\[[A-Za-z][\w.]*\]/g) ?? [], `${customer} ${hash}`).toEqual([]);
        expect(text.match(/\{[\w.]+\}/g) ?? [], `${customer} ${hash}`).toEqual([]);
        cleanup();
      }
    }
  }, 60_000);

  it('keep the report\'s intro line to ten words', () => {
    expect(wordCount(copy('record.lead'))).toBeLessThanOrEqual(10);
    expect(wordCount(copy('record.pending.body'))).toBeLessThanOrEqual(10);
  });
});
