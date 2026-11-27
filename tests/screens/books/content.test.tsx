// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { createTranslator, loadProfile } from '../../../src/profile';
import { invoiceFilter } from '../../../src/screens/books';
import { customerFilter } from '../../../src/screens/customers';
import { supplierFilter } from '../../../src/screens/suppliers';
import { bankFilter } from '../../../src/screens/bank';
import { accountFilter } from '../../../src/screens/accounts';
import { vatFilter } from '../../../src/screens/vat';
import { visibleWords, wordCount } from '../content/words';
import { openScreen, profile } from './helpers';
import texts from '../../../customers/nordlicht/strings/books.json';

const SCREENS = [
  { hash: '#/books', title: 'Invoices', nav: 'shell.nav.books', lead: 'books.invoices.lead' },
  { hash: '#/bank', title: 'Bank', nav: 'shell.nav.bank', lead: 'books.bank.lead' },
  { hash: '#/accounts', title: 'Accounts', nav: 'shell.nav.accounts', lead: 'books.accounts.lead' },
  { hash: '#/customers', title: 'Customers', nav: 'shell.nav.customers', lead: 'books.customers.lead' },
  { hash: '#/suppliers', title: 'Suppliers', nav: 'shell.nav.suppliers', lead: 'books.suppliers.lead' },
  { hash: '#/vat', title: 'VAT', nav: 'shell.nav.vat', lead: 'books.vat.lead' },
];
const BUDGET = 90; // "about 80", as the other screens

beforeEach(() => {
  try {
    window.localStorage.clear();
  } catch {
    // no storage: nothing to clear
  }
  for (const store of [invoiceFilter, customerFilter, supplierFilter, bankFilter, accountFilter, vatFilter]) store.reset();
});
afterEach(cleanup);

describe('the books screens: copy', () => {
  it('keeps the intro line to ten words', () => {
    const t = createTranslator(profile, { dev: false }).t;
    for (const screenInfo of SCREENS) expect(wordCount(t(screenInfo.lead)), screenInfo.lead).toBeLessThanOrEqual(10);
  });

  it('keeps what is on a screen before its rows to about 80 words, for the finance lead and the tax advisor', async () => {
    for (const role of ['finance_lead', 'tax_advisor']) {
      for (const screenInfo of SCREENS) {
        await openScreen(screenInfo.hash, role, screenInfo.title);
        const copyOf = document.querySelector('main')!.cloneNode(true) as Element;
        copyOf.querySelectorAll('tbody').forEach((body) => body.remove());
        const words = visibleWords(copyOf);
        expect(words, `${role} ${screenInfo.title}: ${words} words`).toBeLessThanOrEqual(BUDGET);
        cleanup();
      }
    }
  });

  it('leaves no placeholder or missing string on any screen, for either customer', async () => {
    const unfilled = /\{[\w.]+\}|\[[A-Za-z][\w.]*\]/g;
    for (const customer of ['nordlicht', 'example-saas']) {
      const t = createTranslator(loadProfile(customer), { dev: false }).t;
      for (const screenInfo of SCREENS) {
        await openScreen(screenInfo.hash, 'finance_lead', t(screenInfo.nav), {}, customer);
        expect(document.querySelector('main')!.textContent!.match(unfilled) ?? [], `${customer} ${screenInfo.title}`).toEqual([]);
        cleanup();
      }
    }
  });

  it('writes sentence case with no em dash anywhere in the copy', () => {
    for (const [key, text] of Object.entries(texts.en)) {
      expect(text, key).not.toContain('—');
      // The few words that only name a detail inside another sentence ("Show e-mail address") start small.
      if (!key.endsWith('.name')) expect(text, key).not.toMatch(/^[a-z]/);
    }
  });
});

describe('the books screens: roles', () => {
  it('does not open for the managing director, who only gets the overview', async () => {
    for (const screenInfo of SCREENS) {
      await openScreen('#/home', 'owner', 'Your books');
      window.history.replaceState(null, '', screenInfo.hash);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      await screen.findByRole('heading', { name: 'Not available for your role' });
      expect(document.querySelector('.ds-list')).toBeNull();
      cleanup();
    }
  });
});
