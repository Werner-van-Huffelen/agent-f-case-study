import { beforeAll, describe, expect, it } from 'vitest';
import type { Books } from '../../../src/domain/books';
import { emittedStringKeys } from '../../../src/domain/keys';
import { describeFilter, filterFromJson, filterToJson, stripForRole, viewForRole, viewRows, VIEW_TARGETS, VIEW_STRING_KEYS, type FilterOf } from '../../../src/domain/views';
import { createTranslator, listProfileIds, loadProfile } from '../../../src/profile';
import { distinctPartners, parseWith, realBooks } from './helpers';

let b: Books;
beforeAll(async () => {
  b = await realBooks();
});

describe('describeFilter: the chips', () => {
  it('writes the example as chips, through t(), with the locale\'s numbers and dates', () => {
    const [x, y] = distinctPartners(b, null, 2);
    const parsed = parseWith(b, `invoices over 100.000 € from March to June of ${x.id} and ${y.id}`);
    const { t } = createTranslator(loadProfile('nordlicht'), { dev: true });
    const chips = describeFilter(parsed.filter, t, { locale: 'en-US' });
    expect(chips.map((c) => c.text.replace(/\s/g, ' '))).toEqual([
      'Invoices',
      `Partners: ${x.id}, ${y.id}`,
      'Amount: over €100,000',
      'Date: Mar 1, 2026 to Jun 30, 2026',
    ]);
  });

  it('uses the profile\'s own words and partner names when given', () => {
    const [x] = distinctPartners(b, null, 1);
    const { t } = createTranslator(loadProfile('example-saas'), { dev: true });
    const supplier = describeFilter(parseWith(b, `vendors ${x.id}`, { profileWords: loadProfile('example-saas').vocabulary }).filter, t, {
      partnerLabel: () => 'Name',
    });
    expect(supplier.map((c) => c.text)).toEqual(['Vendors', 'Partner: Name']);
  });

  it('describes every part a filter can have, in German too, without a missing string', () => {
    for (const id of listProfileIds()) {
      for (const language of ['en', 'de'] as const) {
        const profile = { ...loadProfile(id), language };
        const translator = createTranslator(profile, { dev: true });
        const sentences = [
          'invoices over 5k under 9k since September decided by the model on account 6825 containing "rent" no payment found yet credit notes',
          'bank transactions unmatched between 1 March and 30 June',
          'questions about overpayments and classification, open',
          'accounts at least 1.000',
          'Lieferanten',
          'VAT bis Juni',
        ];
        for (const sentence of sentences) {
          const parsed = parseWith(b, sentence);
          const texts = describeFilter(parsed.filter, translator.t, { locale: profile.locale }).map((c) => c.text);
          expect(texts.length).toBeGreaterThan(0);
          expect(texts.filter((text) => text.startsWith('['))).toEqual([]);
        }
        expect(translator.missing()).toEqual([]);
      }
    }
  });

  it('has every key it can ask for in every customer profile, in English and German, in sentence case and without em dashes', () => {
    expect(emittedStringKeys()).toEqual(expect.arrayContaining(VIEW_STRING_KEYS));
    for (const id of listProfileIds()) {
      const profile = loadProfile(id);
      for (const language of ['en', 'de'] as const) {
        const strings = profile.strings[language] ?? {};
        for (const key of VIEW_STRING_KEYS) {
          expect(strings[key], `${id} ${language} ${key}`).toBeTypeOf('string');
          expect(strings[key]).not.toMatch(/[—–]/);
          expect(strings[key]).not.toMatch(/^\p{Ll}.*[:]/u); // a label that has a colon starts with a capital
        }
      }
    }
  });

  it('writes every target', () => {
    const { t } = createTranslator(loadProfile('nordlicht'), { dev: true });
    for (const target of VIEW_TARGETS) {
      const parsed = parseWith(b, 'all', { screen: target });
      expect(describeFilter(parsed.filter, t)[0].kind).toBe('target');
    }
  });
});

describe('a filter survives being saved', () => {
  it('writes and reads back the same filter, BigInt amounts included', () => {
    const parsed = parseWith(b, 'invoices between €1,000.50 and €90,000,000,000 since September');
    const back = filterFromJson(filterToJson(parsed.filter));
    expect(back).toEqual(parsed.filter);
  });

  it('refuses text that is not a filter', () => {
    expect(() => filterFromJson('{"target":"nothing"}')).toThrow();
  });
});

describe('permissions: the tax advisor\'s view has no bank or contact fields', () => {
  const advisor = () => loadProfile('nordlicht').roles.tax_advisor.permissions;
  const lead = () => loadProfile('nordlicht').roles.finance_lead.permissions;

  /** Every IBAN and e-mail address the engine holds, so a leak can be found without printing one. */
  function secrets(): string[] {
    const values = new Set<string>();
    for (const p of b.partners) [p.iban, p.email, p.contact_person].forEach((v) => v && values.add(v));
    for (const t of b.bankTransactions) t.counterparty_iban && values.add(t.counterparty_iban);
    return [...values];
  }

  it('finds secrets to look for', () => {
    expect(secrets().length).toBeGreaterThan(100);
  });

  it.each(VIEW_TARGETS)('%s: nothing of them is left in the rows', (target) => {
    const rows = viewRows(b, target);
    const stripped = stripForRole(target, rows, advisor());
    expect(stripped).toHaveLength(rows.length);
    const text = JSON.stringify(stripped, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
    const leaked = secrets().filter((s) => text.includes(s));
    expect(leaked.length).toBe(0);
    expect(text).not.toMatch(/"(iban|counterparty_iban|email|contact_person)"/);
  });

  it('removes the fields themselves, not just their values', () => {
    const [partner] = stripForRole('customers', viewRows(b, 'customers'), advisor());
    expect(Object.keys(partner)).not.toEqual(expect.arrayContaining(['iban']));
    expect(partner).not.toHaveProperty('iban');
    expect(partner).not.toHaveProperty('email');
    expect(partner).not.toHaveProperty('contact_person');
    expect(partner).toHaveProperty('name');
    const [row] = stripForRole('bank_transactions', viewRows(b, 'bank_transactions'), advisor());
    expect(row.transaction).not.toHaveProperty('counterparty_iban');
    expect(row.transaction).toHaveProperty('amount');
  });

  it('strips an IBAN or an e-mail address written inside a text field', () => {
    const rows = [{ ...viewRows(b, 'invoices')[0], description: 'Pay to DE89 3704 0044 0532 0130 00 or write to someone@example.test please' }];
    const [row] = stripForRole('invoices', rows, advisor());
    expect(row.description).not.toMatch(/DE89|someone@/);
    expect(row.description).toContain('please');
  });

  it('keeps everything for a role that may see it, and never changes the input', () => {
    const rows = viewRows(b, 'customers');
    const before = JSON.stringify(rows);
    expect(stripForRole('customers', rows, lead())[0]).toHaveProperty('iban');
    stripForRole('customers', rows, advisor());
    expect(JSON.stringify(rows)).toBe(before);
  });

  it('a view for the tax advisor has the same count and total as the finance lead\'s, without the fields', () => {
    const filter = parseWith(b, 'unmatched bank transactions').filter as FilterOf<'bank_transactions'>;
    const rows = viewRows(b, 'bank_transactions');
    const forLead = viewForRole(rows, filter, lead());
    const forAdvisor = viewForRole(rows, filter, advisor());
    expect(forAdvisor.count).toBe(forLead.count);
    expect(forAdvisor.totals).toEqual(forLead.totals);
    expect(forAdvisor.rows.length).toBe(forLead.rows.length);
    expect(forAdvisor.rows[0].transaction).not.toHaveProperty('counterparty_iban');
    expect(forLead.rows[0].transaction).toHaveProperty('counterparty_iban');
  });

  it('the managing director gets count and totals, no rows', () => {
    const owner = loadProfile('nordlicht').roles.owner.permissions;
    const view = viewForRole(viewRows(b, 'invoices'), parseWith(b, 'invoices in March').filter as FilterOf<'invoices'>, owner);
    expect(view.count).toBeGreaterThan(0);
    expect(view.rows).toEqual([]);
  });
});
