import { beforeAll, describe, expect, it } from 'vitest';
import type { Books } from '../../../src/domain';
import { parseView } from '../../../src/domain/views';
import type { ViewTarget } from '../../../src/domain/views';
import { createTranslator, getPermissions, loadProfile, wordsLocale } from '../../../src/profile';
import { selectionRows } from '../../../src/screens/lineage/rows';
import type { SelectionTarget } from '../../../src/app/Navigation';
import { buildReply, isView, planScreen, readingOf } from '../../../src/screens/views';
import { VIEW_OF_TARGET } from '../../../src/screens/views/targets';
import { distinctPartners } from '../../domain/views/helpers';
import { books as loadBooks } from '../../domain/fixtures';

const profile = loadProfile('nordlicht');
const { t } = createTranslator(profile, { dev: false });
const TODAY = '2026-11-27';

let books: Books;
beforeAll(async () => {
  books = await loadBooks();
});

const env = (role: string) => ({ books, permissions: getPermissions(profile, role), t, locale: profile.locale, wordsLocale: wordsLocale(profile) });
const reply = (sentence: string, role = 'finance_lead', screen?: ViewTarget) => {
  const parsed = parseView(sentence, { partners: books.partners, accounts: books.accounts, locale: profile.locale, profileWords: profile.vocabulary, today: TODAY, screen });
  return { parsed, reply: buildReply(env(role), 1, sentence, readingOf(parsed)) };
};

describe('the reply to a sentence', () => {
  it("counts what the screen lists for Werner's example, and says how it understood it", () => {
    const [a, b, c] = distinctPartners(books, 'customer', 3);
    const { parsed, reply: r } = reply(`show me all invoices over 100.000 € from March to June of companies ${a.name}, ${b.name} and ${c.name}`, 'finance_lead', 'invoices');
    expect(isView(parsed)).toBe(true);
    const plan = planScreen(parsed.filter, 'EUR');
    const listed = plan.selections.reduce((sum, selection) => sum + selectionRows(books, selection.target, { groupOfPartner: new Map(), seeBankDetails: true }).rows.length, 0);
    expect(r.count).toBe(listed);
    expect(r.chips.map((chip) => chip.kind)).toEqual(['target', 'partner', 'amount', 'dates']);
    expect(r.chips.find((chip) => chip.kind === 'amount')!.text).toMatch(/100\.000/);
    expect(r.chips.find((chip) => chip.kind === 'dates')!.text).toMatch(/1 Mar 2026 to 30 Jun 2026/);
    expect(r.unknown).toEqual([]);
    expect(r.question).toBeNull();
  });

  it('says what to loosen when nothing matches, naming a part that would bring results', () => {
    const { reply: r } = reply('invoices over 100.000 € in March', 'finance_lead', 'invoices');
    expect(r.count).toBe(0);
    expect(r.loosen).toMatch(/100\.000/);
  });

  it('keeps the screen filter for the sentence: the amount, the dates and the partners reach the typed store', () => {
    const [a] = distinctPartners(books, 'customer', 1);
    const { parsed } = reply(`invoices over 10.000 € since March of ${a.name}`, 'finance_lead', 'invoices');
    const plan = planScreen(parsed.filter, 'EUR');
    expect(plan.apply).not.toBeNull();
    expect(plan.skipped).toEqual([]);
  });

  it('lists the parts a screen has no control for instead of dropping them', () => {
    const { reply: r } = reply('invoices decided by a rule over 10.000 €', 'finance_lead', 'invoices');
    expect(r.skipped.some((text) => /Decided by/.test(text))).toBe(true);
    const { reply: vat } = reply('vat containing "rent"', 'finance_lead', 'vat');
    expect(vat.skipped.some((text) => /Contains/.test(text))).toBe(true);
  });

  it('puts the sentence on the screen of its target, and the review has no filter to set', () => {
    for (const [sentence, target] of [
      ['bank transactions over 1.000 €', 'bank_transactions'],
      ['accounts', 'accounts'],
      ['customers', 'customers'],
      ['suppliers', 'suppliers'],
      ['vat over 100 €', 'vat'],
      ['questions', 'questions'],
    ] as const) {
      const { reply: r } = reply(sentence, 'finance_lead', 'invoices');
      expect(r.target, sentence).toBe(target);
      expect(r.view).toBe(VIEW_OF_TARGET[target]);
    }
    expect(reply('questions', 'finance_lead').reply.unfiltered).toBe(true);
  });

  it('asks when a name fits several partners, and sets nothing until it is answered', () => {
    // A word that two partners share, found at runtime.
    const words = new Set(books.partners.flatMap((p) => p.name.split(/\s+/).filter((w) => w.length >= 5)));
    let found: ReturnType<typeof reply> | undefined;
    for (const word of words) {
      const attempt = reply(`invoices of ${word}`, 'finance_lead', 'invoices');
      if (attempt.reply.question && attempt.parsed.unknown.length === 0) {
        found = attempt;
        break;
      }
    }
    expect(found).toBeDefined();
    const q = found!.reply.question!;
    expect(q.candidates.length).toBeGreaterThan(1);
    expect(found!.reply.chips.some((chip) => chip.kind === 'partner')).toBe(false); // nobody was picked
  });

  it('names a word it did not understand and keeps the rest', () => {
    const { reply: r } = reply('invoices over 10.000 € big ones', 'finance_lead', 'invoices');
    expect(r.unknown.join(' ')).toMatch(/big/);
    expect(r.chips.some((chip) => chip.kind === 'amount')).toBe(true);
  });
});

describe('roles', () => {
  const sample = () => books.bankTransactions.find((tx) => tx.reference.length > 6 && tx.counterparty_name.length > 3)!;

  it('gives the tax advisor no bank or contact details in a reply, and nothing found by searching for them', () => {
    const tx = sample();
    const sentence = `bank transactions containing "${tx.counterparty_name}"`;
    const lead = reply(sentence, 'finance_lead', 'bank_transactions');
    const advisor = reply(sentence, 'tax_advisor', 'bank_transactions');
    expect(lead.reply.count).toBeGreaterThan(0);
    expect(advisor.reply.count).toBe(0);

    const everything = JSON.stringify([advisor.reply, reply('invoices over 10.000 €', 'tax_advisor').reply, reply('customers', 'tax_advisor').reply]);
    expect(everything).not.toMatch(/[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,}/); // an IBAN
    expect(everything).not.toMatch(/[^\s@"]+@[^\s@"]+\.[a-z]{2,}/i); // an e-mail address
  });

  it('gives the managing director totals and no way to the rows', () => {
    const { reply: r } = reply('invoices over 10.000 € since March', 'owner');
    expect(r.totalsOnly).toBe(true);
    expect(r.canOpen).toBe(false);
    expect(r.count).toBeGreaterThan(0);
    expect(r.totals.length).toBeGreaterThan(0);
    expect(r.totals.every((total) => total.lineage === null)).toBe(true);
  });

  it('gives every total its rows, and the reply is what the screen shows: the rows add up to the total and to the count', () => {
    for (const [sentence, target] of [
      ['invoices since March', 'invoices'],
      ['open invoices of the last quarter', 'invoices'],
      ['all invoices over 20.000 € from March to June', 'invoices'],
      ['supplier invoices since September', 'invoices'],
      ['credit notes', 'invoices'],
      ['bank transactions over 1.000 € since March', 'bank_transactions'],
      ['matched bank transactions', 'bank_transactions'],
      ['vat since March', 'vat'],
      ['output vat over 100 €', 'vat'],
      ['accounts', 'accounts'],
      ['customers', 'customers'],
      ['suppliers', 'suppliers'],
    ] as const) {
      const { reply: r } = reply(sentence, 'finance_lead', target);
      expect(r.totals.length, sentence).toBeGreaterThan(0);
      let rowsCount = 0;
      r.totals.forEach((total, index) => {
        expect(total.lineage, sentence).not.toBeNull();
        const rows = selectionRows(books, total.lineage as SelectionTarget, { groupOfPartner: new Map(), seeBankDetails: true });
        expect(rows.total.cents, sentence).toBe(total.cents);
        if (target === 'invoices') rowsCount += rows.rows.length;
        else if (index === 0) rowsCount = rows.rows.length;
      });
      expect(rowsCount, sentence).toBe(r.count);
    }
  });
});
