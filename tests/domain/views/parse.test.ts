import { beforeAll, describe, expect, it } from 'vitest';
import type { Books } from '../../../src/domain/books';
import { parseView, type AmountRange, type ViewFilter } from '../../../src/domain/views';
import { numberToCents } from '../../../src/domain/views/amounts';
import { contextOf, distinctPartners, nameWords, parseWith, realBooks } from './helpers';

let b: Books;
beforeAll(async () => {
  b = await realBooks();
});

const eur = (min: bigint | null, max: bigint | null, minInclusive = true, maxInclusive = true, currency: string | null = 'EUR'): AmountRange => ({
  min,
  max,
  minInclusive,
  maxInclusive,
  currency,
});

type Case = [phrasing: string, sentence: string, expected: Record<string, unknown>];

/** Sentences that need no partner: the expected values are the fields of the filter that matter. */
const PHRASINGS: Case[] = [
  ['en amount over, euro sign after', 'invoices over 100.000 €', { target: 'invoices', amount: eur(10000000n, null, false) }],
  ['en amount above, euro sign before, comma grouping', 'invoices above €100,000', { target: 'invoices', amount: eur(10000000n, null, false) }],
  ['de amount unter, no currency', 'Rechnungen unter 5.000', { target: 'invoices', amount: eur(null, 500000n, true, false, null) }],
  ['en amount between with k', 'invoices between 1k and 5k', { target: 'invoices', amount: eur(100000n, 500000n, true, true, null) }],
  ['en dollar sign maps to USD, decimal comma', 'invoices over $2.500,50', { amount: eur(250050n, null, false, true, 'USD') }],
  ['de amount zwischen with euro', 'Rechnungen zwischen 1.000 € und 5.000 €', { amount: eur(100000n, 500000n) }],
  ['de mindestens with Mio', 'Rechnungen mindestens 2 Mio', { amount: eur(200000000n, null, true, true, null) }],
  ['en at most with decimal k', 'invoices at most 1.5k EUR', { amount: eur(null, 150000n, true, true, 'EUR') }],
  ['en a single month', 'invoices in March', { dates: { from: '2026-03-01', to: '2026-03-31' } }],
  ['en a quarter', 'invoices Q3', { dates: { from: '2026-07-01', to: '2026-09-30' } }],
  ['en a quarter with a year', 'invoices in Q4 2025', { dates: { from: '2025-10-01', to: '2025-12-31' } }],
  ['en since a month', 'invoices since September', { dates: { from: '2026-09-01', to: null } }],
  ['de seit a month', 'Rechnungen seit September', { dates: { from: '2026-09-01', to: null } }],
  ['en between two day-months', 'invoices between 1 March and 30 June', { dates: { from: '2026-03-01', to: '2026-06-30' } }],
  ['de vom bis with day dots', 'Rechnungen vom 1. März bis 30. Juni', { dates: { from: '2026-03-01', to: '2026-06-30' } }],
  ['en from month to month', 'invoices from March to June', { dates: { from: '2026-03-01', to: '2026-06-30' } }],
  ['de letztes Quartal', 'Rechnungen im letzten Quartal', { dates: { from: '2026-07-01', to: '2026-09-30' } }],
  ['en last quarter', 'invoices last quarter', { dates: { from: '2026-07-01', to: '2026-09-30' } }],
  ['en a year', 'invoices 2025', { dates: { from: '2025-01-01', to: '2025-12-31' } }],
  ['en before a month', 'invoices before March', { dates: { from: null, to: '2026-02-28' } }],
  ['de bis a month', 'Rechnungen bis Juni', { dates: { from: null, to: '2026-06-30' } }],
  ['en ISO dates', 'invoices from 2026-03-15 to 2026-04-15', { dates: { from: '2026-03-15', to: '2026-04-15' } }],
  ['de numeric dates with dots', 'Rechnungen vom 15.03.2026 bis 15.04.2026', { dates: { from: '2026-03-15', to: '2026-04-15' } }],
  ['de numeric date, day first in de-DE', 'Rechnungen am 03/06/2026', { dates: { from: '2026-06-03', to: '2026-06-03' } }],
  ['en a month not yet reached means the last one', 'invoices in December', { dates: { from: '2025-12-01', to: '2025-12-31' } }],
  ['en status open', 'unpaid invoices', { status: ['open'] }],
  ['en status paid', 'paid invoices', { status: ['paid'] }],
  ['en no payment found yet', 'invoices with no payment found yet', { status: ['no_payment_found'] }],
  ['de überfällig is no payment found', 'überfällige Rechnungen', { status: ['no_payment_found'] }],
  ['en corrected', 'corrected invoices', { status: ['corrected'] }],
  ['de korrigiert', 'korrigierte Rechnungen', { status: ['corrected'] }],
  ['en waiting on a question', 'invoices waiting on a question', { status: ['waiting_on_question'] }],
  ['de mit offener Frage', 'Rechnungen mit offener Frage', { status: ['waiting_on_question'] }],
  ['en credit notes', 'credit notes over 500', { kinds: ['credit_notes'], amount: eur(50000n, null, false, true, null) }],
  ['de Gutschriften', 'Gutschriften', { kinds: ['credit_notes'] }],
  ['en supplier invoices', 'supplier invoices in Q2', { kinds: ['supplier'], dates: { from: '2026-04-01', to: '2026-06-30' } }],
  ['de Eingangsrechnungen', 'Eingangsrechnungen', { kinds: ['supplier'] }],
  ['en sales invoices', 'sales invoices from March', { kinds: ['sales'], dates: { from: '2026-03-01', to: null } }],
  ['en decided by the model', 'invoices decided by the model', { decidedBy: ['model'] }],
  ['de entschieden von Regel', 'Rechnungen entschieden von einer Regel', { decidedBy: ['rule'] }],
  ['en decided by a rule or a person', 'invoices decided by rule or person', { decidedBy: ['rule', 'person'] }],
  ['en booked to an account', 'invoices on account 6825', { accounts: ['6825'] }],
  ['de Konto', 'Rechnungen auf Konto 6825', { accounts: ['6825'] }],
  ['en free text in quotes', 'invoices containing "consulting"', { text: 'consulting' }],
  ['de free text', 'Rechnungen mit Text Miete', { text: 'Miete' }],
  ['en unmatched bank transactions', 'unmatched bank transactions', { target: 'bank_transactions', status: ['unmatched'] }],
  ['de nicht zugeordnete Zahlungen', 'nicht zugeordnete Zahlungen im Oktober', { target: 'bank_transactions', status: ['unmatched'], dates: { from: '2026-10-01', to: '2026-10-31' } }],
  ['en bank amount', 'payments under 100 in October', { target: 'bank_transactions', amount: eur(null, 10000n, true, false, null) }],
  ['en customers', 'show me all customers', { target: 'customers' }],
  ['de Lieferanten', 'zeige mir alle Lieferanten', { target: 'suppliers' }],
  ['en profile words: vendors', 'vendors', { target: 'suppliers' }],
  ['en VAT with a quarter', 'VAT in Q2', { target: 'vat', dates: { from: '2026-04-01', to: '2026-06-30' } }],
  ['de Umsatzsteuer', 'Umsatzsteuer im Q1', { target: 'vat', dates: { from: '2026-01-01', to: '2026-03-31' } }],
  ['en open questions of one type', 'open questions about overpayments', { target: 'questions', status: ['open'], questionTypes: ['overpayment'] }],
  ['de Rückfragen', 'offene Rückfragen', { target: 'questions', status: ['open'] }],
  ['en accounts by size', 'accounts over 100.000', { target: 'accounts', amount: eur(10000000n, null, false, true, null) }],
  ['en one account', 'account 6825', { target: 'accounts', accounts: ['6825'] }],
];

describe('phrasings turn into the expected filters', () => {
  it('has at least 30 phrasings in English and German', () => {
    expect(PHRASINGS.length).toBeGreaterThanOrEqual(30);
    expect(PHRASINGS.filter(([name]) => name.startsWith('de ')).length).toBeGreaterThanOrEqual(10);
    expect(PHRASINGS.filter(([name]) => name.startsWith('en ')).length).toBeGreaterThanOrEqual(20);
  });

  it.each(PHRASINGS)('%s', (_name, sentence, expected) => {
    const parsed = parseWith(b, sentence);
    expect(parsed.unknown).toEqual([]);
    expect(parsed.ambiguous).toEqual([]);
    expect(parsed.filter).toMatchObject(expected);
  });

  it('uses the screen when the sentence names no target, and says so', () => {
    const parsed = parseWith(b, 'over 5.000', { screen: 'bank_transactions' });
    expect(parsed.target).toBe('bank_transactions');
    expect(parsed.targetSource).toBe('screen');
    expect(parsed.filter).toMatchObject({ amount: eur(500000n, null, false, true, null) });
    expect(parseWith(b, 'over 5.000').targetSource).toBe('default');
    expect(parseWith(b, 'bank payments').targetSource).toBe('sentence');
  });

  it('shows how it understood: one chip per part, in the order written, with the words as written', () => {
    const parsed = parseWith(b, 'show me invoices over 100.000 € from March to June');
    expect(parsed.understood).toEqual([
      { kind: 'target', source: 'invoices' },
      { kind: 'amount', source: 'over 100.000 €' },
      { kind: 'dates', source: 'from March to June' },
    ]);
  });
});

describe('the example sentence, with three real partners picked from the data', () => {
  it('"show me all invoices over 100.000 € from March to June of companies X, Y and Z"', () => {
    const three = distinctPartners(b, null, 3);
    expect(three).toHaveLength(3);
    const sentence = `show me all invoices over 100.000 € from March to June of companies ${three[0].name}, ${three[1].name} and ${three[2].name}`;
    const parsed = parseWith(b, sentence);
    expect(parsed.unknown).toEqual([]);
    expect(parsed.ambiguous).toEqual([]);
    expect(parsed.target).toBe('invoices');
    expect(parsed.filter).toEqual({
      target: 'invoices',
      kinds: [],
      partnerIds: three.map((p) => p.id),
      amount: eur(10000000n, null, false),
      dates: { from: '2026-03-01', to: '2026-06-30' },
      status: [],
      accounts: [],
      decidedBy: [],
      text: null,
    });
  });

  it('the German form: "zeige mir alle Rechnungen über 100.000 € von März bis Juni von X und Y"', () => {
    const [x, y] = distinctPartners(b, null, 2);
    const parsed = parseWith(b, `zeige mir alle Rechnungen über 100.000 € von März bis Juni von ${x.name} und ${y.name}`);
    expect(parsed.unknown).toEqual([]);
    expect(parsed.ambiguous).toEqual([]);
    expect(parsed.filter).toMatchObject({
      target: 'invoices',
      partnerIds: [x.id, y.id],
      amount: eur(10000000n, null, false),
      dates: { from: '2026-03-01', to: '2026-06-30' },
    });
  });

  it('finds partners by id, in any case', () => {
    const [x, y] = distinctPartners(b, null, 2);
    const parsed = parseWith(b, `invoices of ${x.id.toLowerCase()} and ${y.id} over 5000`);
    expect(parsed.filter).toMatchObject({ partnerIds: [x.id, y.id], amount: eur(500000n, null, false, true, null) });
    expect(parsed.unknown).toEqual([]);
  });
});

describe('partners by name', () => {
  it('is forgiving of case and legal form', () => {
    for (const p of distinctPartners(b, null, 3)) {
      const core = nameWords(p.name).join(' ');
      const variants = [p.name, p.name.toUpperCase(), p.name.toLowerCase(), core, `${core} gmbh`];
      for (const variant of variants) {
        const parsed = parseWith(b, `invoices of ${variant}`);
        expect(parsed.ambiguous).toEqual([]);
        expect(parsed.filter).toMatchObject({ partnerIds: [p.id] });
      }
    }
  });

  it('is forgiving of a spelling slip in a long word', () => {
    const slip = (word: string) => `${word.slice(0, 2)}${word[3]}${word[2]}${word.slice(4)}`; // two letters swapped
    let tried = 0;
    for (const p of distinctPartners(b, null, 20, true)) {
      const words = nameWords(p.name);
      const long = words.find((w) => w.length >= 6 && /^[a-z]+$/.test(w));
      if (!long) continue;
      const typed = words.map((w) => (w === long ? slip(w) : w)).join(' ');
      const parsed = parseWith(b, `invoices of ${typed}`);
      expect(parsed.filter).toMatchObject({ partnerIds: [p.id] });
      tried++;
    }
    expect(tried).toBeGreaterThan(0);
  });

  it('finds customers and suppliers lists by name too', () => {
    const [s] = distinctPartners(b, 'supplier', 1);
    const parsed = parseWith(b, `suppliers ${s.name}`);
    expect(parsed.target).toBe('suppliers');
    expect(parsed.filter).toMatchObject({ partnerIds: [s.id] });
  });
});

describe('it never guesses', () => {
  it('reports words it does not understand, as written, and keeps what it understood', () => {
    const parsed = parseWith(b, 'show me the big ones over 100.000 €');
    expect(parsed.unknown).toEqual(['big ones']);
    expect(parsed.filter).toMatchObject({ target: 'invoices', amount: eur(10000000n, null, false) });
  });

  it('reports each separate unknown phrase', () => {
    const parsed = parseWith(b, 'purple invoices in March with zebra stripes');
    expect(parsed.unknown).toEqual(['purple', 'zebra stripes']);
  });

  it('reports a name that matches nobody', () => {
    expect(parseWith(b, 'invoices of Zzyzx Qwertz GmbH').unknown).toEqual(['Zzyzx Qwertz GmbH']);
  });

  it('reports numbers and currency signs it could not use', () => {
    expect(parseWith(b, 'invoices 12345').unknown).toEqual(['12345']);
    expect(parseWith(b, 'invoices over').unknown).toEqual(['over']);
  });

  it('ignores real stop words silently, in both languages, and nothing else', () => {
    expect(parseWith(b, 'show me all of the invoices').unknown).toEqual([]);
    expect(parseWith(b, 'bitte zeige mir alle der Rechnungen').unknown).toEqual([]);
    expect(parseWith(b, 'large invoices').unknown).toEqual(['large']);
    expect(parseWith(b, 'important invoices').unknown).toEqual(['important']);
  });

  it('reports a part the target cannot be filtered by, instead of dropping it', () => {
    const parsed = parseWith(b, 'customers over 5.000 in March');
    expect(parsed.target).toBe('customers');
    expect(parsed.unknown).toEqual(['over 5.000', 'in March']);
    expect(parsed.filter).toEqual({ target: 'customers', partnerIds: [], text: null });
  });

  it('reports a status that does not fit the target', () => {
    const parsed = parseWith(b, 'paid bank transactions');
    expect(parsed.target).toBe('bank_transactions');
    expect(parsed.unknown).toEqual(['paid']);
  });

  it('reports a second date range and a second target instead of choosing', () => {
    expect(parseWith(b, 'invoices in March and in June').unknown).toEqual(['in June']);
    const two = parseWith(b, 'invoices and bank transactions');
    expect(two.target).toBe('invoices');
    expect(two.unknown).toEqual(['bank transactions']);
  });

  it('does not make a name out of a word that is only close to one', () => {
    expect(parseWith(b, 'invoices of xyz').unknown).toEqual(['xyz']);
  });
});

describe('a name that fits several partners is reported, not chosen', () => {
  it('lists every candidate and leaves the partner filter empty', () => {
    const owners = new Map<string, string[]>();
    for (const p of b.partners) for (const w of new Set(nameWords(p.name))) owners.set(w, [...(owners.get(w) ?? []), p.id]);
    const shared = [...owners.entries()].find(([w, ids]) => ids.length >= 2 && w.length >= 4 && /^[a-z]+$/.test(w));
    expect(shared, 'the data has a word shared by two partners').toBeDefined();
    const [word, ids] = shared!;
    const parsed = parseWith(b, `invoices of ${word}`);
    expect(parsed.ambiguous).toHaveLength(1);
    expect(parsed.ambiguous[0].word.toLowerCase()).toBe(word);
    expect([...parsed.ambiguous[0].candidates].sort()).toEqual([...ids].sort());
    expect(parsed.filter).toMatchObject({ partnerIds: [] });
    expect(parsed.unknown).toEqual([]);
  });

  it('settles on the partner whose whole name it is, when the sentence gives exactly that', () => {
    const context = contextOf(b, {
      partners: [
        { id: 'T001', name: 'Alder KG', type: 'customer' },
        { id: 'T002', name: 'Alder Bau GmbH', type: 'customer' },
        { id: 'T003', name: 'Birke AG', type: 'supplier' },
        { id: 'T004', name: 'Birke GmbH', type: 'supplier' },
      ],
    });
    expect(parseView('invoices of Alder KG', context).filter).toMatchObject({ partnerIds: ['T001'] });
    expect(parseView('invoices of Alder', context).filter).toMatchObject({ partnerIds: ['T001'] });
    expect(parseView('invoices of Birke GmbH', context).filter).toMatchObject({ partnerIds: ['T004'] });
    const both = parseView('invoices of Birke', context);
    expect(both.ambiguous).toEqual([{ word: 'Birke', candidates: ['T003', 'T004'] }]);
    expect(both.filter).toMatchObject({ partnerIds: [] });
  });
});

describe('lists of partners', () => {
  const core = (name: string) => nameWords(name).join(' ');
  it.each([
    ['and', 'invoices of'],
    ['und', 'rechnungen von'],
    ['or', 'invoices of'],
    ['oder', 'rechnungen von'],
  ])('splits two partners on "%s" without leaving the word in the first name', (word, lead) => {
    const [x, y] = distinctPartners(b, null, 2);
    for (const [first, second] of [[x.name, y.name], [core(x.name), core(y.name)]]) {
      const parsed = parseWith(b, `${lead} ${first} ${word} ${second}`);
      expect(parsed.unknown).toEqual([]);
      expect(parsed.ambiguous).toEqual([]);
      expect(parsed.filter).toMatchObject({ partnerIds: [x.id, y.id] });
    }
  });

  it('splits three partners on commas and a last "and" / "or"', () => {
    const three = distinctPartners(b, null, 3);
    for (const word of ['and', 'or', 'und', 'oder']) {
      const [a, c, d] = three.map((p) => core(p.name));
      const parsed = parseWith(b, `invoices of ${a}, ${c} ${word} ${d}`);
      expect(parsed.unknown).toEqual([]);
      expect(parsed.filter).toMatchObject({ partnerIds: three.map((p) => p.id) });
    }
    const [a, c, d] = three.map((p) => core(p.name));
    expect(parseWith(b, `invoices of ${a} and ${c} and ${d}`).filter).toMatchObject({ partnerIds: three.map((p) => p.id) });
  });

  it('keeps an "and" that is part of one name', () => {
    const context = contextOf(b, { partners: [{ id: 'T001', name: 'Alder und Söhne GmbH', type: 'customer' }, { id: 'T002', name: 'Birke AG', type: 'customer' }] });
    expect(parseView('invoices of Alder und Söhne and Birke', context).filter).toMatchObject({ partnerIds: ['T001', 'T002'] });
  });
});

describe('only the partners that fit what is asked are candidates', () => {
  const made = () => contextOf(b, {
    partners: [
      { id: 'T001', name: 'Birke AG', type: 'customer' },
      { id: 'T002', name: 'Birke GmbH', type: 'supplier' },
      { id: 'T003', name: 'Linde Bau', type: 'supplier' },
    ],
  });
  it('asks nothing for sales invoices and customers: only customers fit', () => {
    for (const sentence of ['sales invoices of Birke', 'receivables of Birke', 'customer invoices of Birke']) {
      const parsed = parseView(sentence, made());
      expect(parsed.ambiguous, sentence).toEqual([]);
      expect(parsed.filter).toMatchObject({ partnerIds: ['T001'] });
    }
    expect(parseView('customers Birke', made()).filter).toMatchObject({ target: 'customers', partnerIds: ['T001'] });
  });
  it('asks nothing for supplier invoices and suppliers: only suppliers fit', () => {
    expect(parseView('payables of Birke', made()).filter).toMatchObject({ partnerIds: ['T002'] });
    expect(parseView('suppliers Birke', made()).filter).toMatchObject({ target: 'suppliers', partnerIds: ['T002'] });
  });
  it('keeps both for invoices in general, credit notes and bank transactions', () => {
    for (const sentence of ['invoices of Birke', 'credit notes of Birke', 'bank transactions of Birke']) {
      expect(parseView(sentence, made()).ambiguous, sentence).toEqual([{ word: 'Birke', candidates: ['T001', 'T002'] }]);
    }
  });
  it('falls back to every partner when none of the right type fits the name', () => {
    expect(parseView('sales invoices of Linde', made()).filter).toMatchObject({ partnerIds: ['T003'] });
  });
});

describe('numbers', () => {
  it.each([
    ['100.000', 10000000n],
    ['100,000', 10000000n],
    ['5000', 500000n],
    ['2.500,50', 250050n],
    ['2,500.50', 250050n],
    ['1,5', 150n],
    ['1.234.567', 123456700n],
    ['0.500', 50n],
  ])('reads %s as cents without a float', (text, cents) => {
    expect(numberToCents(text)).toBe(cents);
  });

  it('rejects sub-cent amounts', () => {
    expect(numberToCents('1,2345')).toBeNull();
  });

  it('keeps big amounts exact', () => {
    const parsed = parseView('invoices over 90071992547409.93', contextOf(b));
    expect((parsed.filter as Extract<ViewFilter, { target: 'invoices' }>).amount?.min).toBe(9007199254740993n);
  });
});

describe('the profile words and the clock', () => {
  it("knows the customer's own words from the profile", () => {
    const context = contextOf(b, { profileWords: { customer: 'client', supplier: 'vendor', invoice: 'bill' } });
    expect(parseView('all bills', context).target).toBe('invoices');
    expect(parseView('vendor bills', context).filter).toMatchObject({ target: 'invoices', kinds: ['supplier'] });
    expect(parseView('clients', context).target).toBe('customers');
    expect(parseView('all vendors', context).target).toBe('suppliers');
  });

  it('does not know a word the profile does not give', () => {
    const context = contextOf(b, { profileWords: { customer: 'customer', supplier: 'supplier', invoice: 'invoice' } });
    expect(parseView('bills', context).unknown).toEqual(['bills']);
  });

  it('takes today from the context: relative dates move with it', () => {
    const parse = (today: string) => parseView('invoices last quarter', contextOf(b, { today })).filter;
    expect(parse('2026-11-27')).toMatchObject({ dates: { from: '2026-07-01', to: '2026-09-30' } });
    expect(parse('2027-02-10')).toMatchObject({ dates: { from: '2026-10-01', to: '2026-12-31' } });
    expect(parse('2026-03-02')).toMatchObject({ dates: { from: '2025-10-01', to: '2025-12-31' } });
  });

  it('reads a numeric date month-first for en-US', () => {
    const parsed = parseView('invoices on 03/06/2026', contextOf(b, { locale: 'en-US' }));
    expect(parsed.filter).toMatchObject({ dates: { from: '2026-03-06', to: '2026-03-06' } });
  });
});
