// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppDataProvider } from '../../../src/app/AppData';
import { AppStateProvider } from '../../../src/app/AppState';
import { NavigationProvider, useNavigator } from '../../../src/app/Navigation';
import type { LineageTarget } from '../../../src/app/Navigation';
import { ProfileProvider } from '../../../src/profile';
import { LineagePanel } from '../../../src/screens/lineage';
import { formatMoney, toCents } from '../../../src/data/money';
import {
  balanceLineage,
  findWhileChecking,
  findingLineage,
  openCreditNotesLineage,
  openPayablesLineage,
  openReceivablesLineage,
  transactionLineage,
} from '../../../src/domain';
import { loadBooksOnce, savedAs } from '../../app/helpers';

const LOCALE = 'de-DE';
const money = (cents: number, currency = 'EUR') => formatMoney(cents, currency, LOCALE);
// getByText collapses no-break spaces in the page's text, so its matcher string must be collapsed too.
const plain = (cents: number) => money(cents).replace(/\s/g, ' ');

function Host({ start }: { start: LineageTarget }) {
  const { panel, openPanel, closePanel } = useNavigator();
  return (
    <>
      <button type="button" onClick={() => openPanel({ type: 'lineage', target: start })}>
        open lineage
      </button>
      {panel?.type === 'lineage' && <LineagePanel target={panel.target} onClose={closePanel} />}
    </>
  );
}

async function open(start: LineageTarget, role = 'finance_lead') {
  window.history.replaceState(null, '', '#/books');
  render(
    <ProfileProvider defaultCustomer="nordlicht">
      <AppStateProvider storage={savedAs('nordlicht', { role })}>
        <NavigationProvider defaultView="books">
          <AppDataProvider load={loadBooksOnce}>
            <Host start={start} />
          </AppDataProvider>
        </NavigationProvider>
      </AppStateProvider>
    </ProfileProvider>,
  );
  const opener = await screen.findByRole('button', { name: 'open lineage' });
  opener.focus();
  fireEvent.click(opener);
  await screen.findByRole('dialog');
  return opener;
}

const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));

beforeEach(() => window.history.replaceState(null, '', '#/books'));
afterEach(cleanup);

describe('the open receivables lineage', () => {
  it('shows the invoices behind the figure, which add up to it, with the open credit notes apart', async () => {
    const books = await loadBooksOnce();
    const lineage = openReceivablesLineage(books);
    await open({ kind: 'total', id: 'openReceivables' });
    const panel = screen.getByRole('dialog');

    // the total and the reported figure are the summary's
    expect(lineage.matchesReported).toBe(true);
    expect(within(panel).getAllByText(plain(toCents(books.summary.open_items_eur_only.receivables))).length).toBeGreaterThanOrEqual(2);

    // every invoice line is there, once, with its own open amount; together they are the total
    const lines = lineage.byPartner.flatMap((p) => p.invoices);
    const shown = within(panel).getAllByRole('button', { name: /^Open on / });
    expect(shown.map((b) => b.getAttribute('aria-label')).sort()).toEqual(lines.map((l) => `Open on ${l.id}, ${money(l.open.cents)}`).sort());
    expect(lines.reduce((sum, l) => sum + l.open.cents, 0)).toBe(lineage.total.cents);
    for (const partner of lineage.byPartner.slice(0, 3)) {
      expect(within(panel).getAllByText(plain(partner.subtotal.cents)).length).toBeGreaterThan(0);
    }

    // the credit notes are left out of the total and shown separately
    const credits = within(panel).getAllByRole('button', { name: /^Open credit note / });
    expect(credits).toHaveLength(lineage.creditNotesLeftOut.items.length);
    expect(shown.length + credits.length).toBe(lines.length + lineage.creditNotesLeftOut.items.length);
    expect(within(panel).getByText('Open credit notes, not in this total')).toBeTruthy();
    expect(within(panel).getByText(plain(lineage.creditNotesLeftOut.total.cents))).toBeTruthy();
    expect(within(panel).getByText(plain(lineage.netPosition.cents))).toBeTruthy();
    expect(lineage.total.cents - lineage.creditNotesLeftOut.total.cents).toBe(lineage.netPosition.cents);
  });

  it('opens the lineage of an invoice from a line, deeper', async () => {
    const books = await loadBooksOnce();
    const first = openReceivablesLineage(books).byPartner[0].invoices[0];
    await open({ kind: 'total', id: 'openReceivables' });
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^Open on ${first.id},`) })[0]);
    expect(await screen.findByRole('heading', { name: `Where ${first.id} came from` })).toBeTruthy();
    // the path leads back up to the total
    fireEvent.click(within(screen.getByRole('navigation', { name: /path/i })).getAllByRole('button', { name: 'Open receivables' })[0]);
    expect(await screen.findByRole('heading', { name: 'Where open receivables came from' })).toBeTruthy();
  });
});

describe('the lineage of an invoice', () => {
  it('shows its source row and load, and the path down to them', async () => {
    const books = await loadBooksOnce();
    const invoice = books.invoices.find((i) => i.direction === 'receivable' && i.type === 'invoice' && toCents(i.payment.open.amount) > 0)!;
    await open({ kind: 'invoice', id: invoice.id });
    const panel = screen.getByRole('dialog');
    const { file, row, load } = invoice.source;
    expect(within(panel).getAllByText(`Row ${row} in ${file}`).length).toBeGreaterThan(1);
    expect(within(panel).getByText(new RegExp(`^${load}, `))).toBeTruthy();
    const path = within(panel).getByRole('navigation', { name: /path/i });
    expect(within(path).getByText('Open receivables')).toBeTruthy();
    expect(within(path).getByText(invoice.partner_name)).toBeTruthy();
    expect(within(path).getByText(`Row ${row} in ${file}`)).toBeTruthy();
    // the four tabs
    expect(within(panel).getAllByRole('tab').map((x) => x.textContent)).toEqual(['Where from', 'Postings', 'Versions', 'Who decided']);
  });

  it('lists the versions in row order and marks the one the books came from', async () => {
    const books = await loadBooksOnce();
    const invoice = books.invoices.find((i) => {
      const at = i.history.findIndex((h) => h.load === i.source.load && h.row === i.source.row);
      return i.history.length > 1 && at >= 0 && at < i.history.length - 1;
    })!;
    expect(invoice).toBeTruthy();
    await open({ kind: 'invoice', id: invoice.id });
    tab('Versions');
    const items = within(screen.getByRole('tabpanel')).getAllByRole('listitem').filter((li) => li.className.includes('ds-lineage__version'));
    expect(items.map((li) => li.querySelector('.ds-lineage__version-title')!.textContent)).toEqual(
      invoice.history.map((h) => `Row ${h.row} in ${h.file}`),
    );
    const current = invoice.history.findIndex((h) => h.load === invoice.source.load && h.row === invoice.source.row);
    items.forEach((li, i) => expect(within(li).queryByText('In your books') !== null).toBe(i === current));
  });

  it('says the model saw only the description and the supplier category where the model decided', async () => {
    const books = await loadBooksOnce();
    const decided = books.invoices.find((i) => i.classification.decided_by === 'model')!;
    await open({ kind: 'invoice', id: decided.id });
    tab('Who decided');
    expect(screen.getByText('The model saw only the description and the supplier category.')).toBeTruthy();
    expect(screen.getByText(decided.classification.model_input!)).toBeTruthy();

    cleanup();
    const byRule = books.invoices.find((i) => i.classification.decided_by === 'rule')!;
    await open({ kind: 'invoice', id: byRule.id });
    tab('Who decided');
    expect(screen.queryByText(/The model saw only/)).toBeNull();
    expect(screen.getByText(byRule.classification.rule!)).toBeTruthy();
  });

  it('shows the tax advisor account numbers and debit and credit, and the finance lead plain words', async () => {
    const books = await loadBooksOnce();
    const invoice = books.invoices[0];
    await open({ kind: 'invoice', id: invoice.id }, 'tax_advisor');
    tab('Postings');
    let panel = screen.getByRole('tabpanel');
    expect(within(panel).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Account', 'Name', 'Debit', 'Credit']);
    for (const p of invoice.postings) expect(within(panel).getAllByText(p.account).length).toBeGreaterThan(0);

    cleanup();
    await open({ kind: 'invoice', id: invoice.id }, 'finance_lead');
    tab('Postings');
    panel = screen.getByRole('tabpanel');
    expect(within(panel).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Booked to', 'Amount']);
    expect(within(panel).queryByText(invoice.postings[0].account)).toBeNull();
  });

  it('shows bank and contact details to the finance lead only', async () => {
    const books = await loadBooksOnce();
    const invoice = books.invoices.find((i) => {
      const p = books.partnerById.get(i.partner_id);
      return p?.iban && p.email && books.bankTransactions.some((t) => t.match?.invoices.includes(i.id));
    })!;
    const partner = books.partnerById.get(invoice.partner_id)!;
    const tx = books.bankTransactions.find((t) => t.match?.invoices.includes(invoice.id))!;

    await open({ kind: 'invoice', id: invoice.id }, 'finance_lead');
    let panel = screen.getByRole('dialog');
    // Masked until asked for (F12).
    expect(within(panel).queryByText(partner.iban)).toBeNull();
    expect(within(panel).queryByText(partner.email)).toBeNull();
    for (const toggle of within(panel).getAllByRole('button', { name: /^Show / })) fireEvent.click(toggle);
    expect(within(panel).getByText(partner.iban)).toBeTruthy();
    expect(within(panel).getByText(partner.email)).toBeTruthy();
    expect(within(panel).getAllByText(new RegExp(tx.counterparty_name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).length).toBeGreaterThan(0);

    for (const role of ['tax_advisor', 'owner']) {
      cleanup();
      await open({ kind: 'invoice', id: invoice.id }, role);
      panel = screen.getByRole('dialog');
      expect(within(panel).queryByText(partner.iban), role).toBeNull();
      expect(within(panel).queryByText(partner.email), role).toBeNull();
      expect(within(panel).getByText(new RegExp(`^${tx.id}, `)).textContent).not.toContain(tx.counterparty_name);
    }
  });

  it('opens an account balance from a posting amount', async () => {
    const books = await loadBooksOnce();
    const invoice = books.invoices[0];
    await open({ kind: 'invoice', id: invoice.id }, 'tax_advisor');
    tab('Postings');
    const account = invoice.postings[0].account;
    const side = toCents(invoice.postings[0].debit) !== 0 ? 'debit' : 'credit';
    const name = books.accountById.get(account)!.name;
    fireEvent.click(within(screen.getByRole('tabpanel')).getByRole('button', { name: new RegExp(`^${name}, ${side}`) }));
    expect(await screen.findByRole('heading', { name: `Where the balance of ${account} ${name} came from` })).toBeTruthy();
    // the balance is the books' own
    expect(screen.getAllByText(plain(books.accountBalances.get(account)!)).length).toBeGreaterThan(0);
  });
});

describe('the lineage of the open credit notes', () => {
  it('lists the credit notes behind the figure, which add up to it', async () => {
    const books = await loadBooksOnce();
    const lineage = openCreditNotesLineage(books);
    await open({ kind: 'total', id: 'openCreditNotes' });
    const panel = screen.getByRole('dialog');
    expect(within(panel).getByRole('heading', { name: 'Where open credit notes came from' })).toBeTruthy();
    expect(within(panel).getAllByText(plain(books.openItems.creditNotes)).length).toBeGreaterThan(0);
    const lines = lineage.byPartner.flatMap((p) => p.invoices);
    const shown = within(panel).getAllByRole('button', { name: /^Open credit note / });
    expect(shown.map((b) => b.getAttribute('aria-label')).sort()).toEqual(lines.map((l) => `Open credit note ${l.id}, ${money(l.open.cents)}`).sort());
    expect(lines.reduce((sum, l) => sum + l.open.cents, 0)).toBe(books.openItems.creditNotes);
  });

  it('opens the credit note itself from a line, and leads back up to the credit notes', async () => {
    const books = await loadBooksOnce();
    const first = openCreditNotesLineage(books).byPartner[0].invoices[0];
    await open({ kind: 'total', id: 'openCreditNotes' });
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^Open credit note ${first.id},`) })[0]);
    expect(await screen.findByRole('heading', { name: `Where ${first.id} came from` })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('navigation', { name: /path/i })).getAllByRole('button', { name: 'Open credit notes' })[0]);
    expect(await screen.findByRole('heading', { name: 'Where open credit notes came from' })).toBeTruthy();
  });
});

describe('the lineage of the open payables', () => {
  it('lists the supplier invoices behind the figure, which add up to the reported payables', async () => {
    const books = await loadBooksOnce();
    const lineage = openPayablesLineage(books);
    await open({ kind: 'total', id: 'openPayables' });
    const panel = screen.getByRole('dialog');
    expect(within(panel).getByRole('heading', { name: 'Where open payables came from' })).toBeTruthy();
    expect(within(panel).getAllByText(plain(toCents(books.summary.open_items_eur_only.payables))).length).toBeGreaterThanOrEqual(2);
    expect(within(panel).getByText('The invoices below add up to this figure.')).toBeTruthy();
    const lines = lineage.byPartner.flatMap((p) => p.invoices);
    const shown = within(panel).getAllByRole('button', { name: /^Open on / });
    expect(shown.map((b) => b.getAttribute('aria-label')).sort()).toEqual(lines.map((l) => `Open on ${l.id}, ${money(l.open.cents)}`).sort());
  });

  it('opens a supplier invoice from a line, with the payables in its path', async () => {
    const books = await loadBooksOnce();
    const first = openPayablesLineage(books).byPartner[0].invoices[0];
    await open({ kind: 'total', id: 'openPayables' });
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^Open on ${first.id},`) })[0]);
    expect(await screen.findByRole('heading', { name: `Where ${first.id} came from` })).toBeTruthy();
    expect(within(screen.getByRole('navigation', { name: /path/i })).getByText('Open payables')).toBeTruthy();
  });
});

describe('the lineage of the books balance', () => {
  it.each([
    ['balanceDebits', 'Where the debits of the books came from'],
    ['balanceCredits', 'Where the credits of the books came from'],
  ] as const)('%s shows both sides from the postings, by account', async (id, title) => {
    const books = await loadBooksOnce();
    const lineage = balanceLineage(books);
    await open({ kind: 'total', id }, 'tax_advisor');
    const panel = screen.getByRole('dialog');
    expect(within(panel).getByRole('heading', { name: title })).toBeTruthy();
    expect(lineage.balanced).toBe(true);
    // both sides are the summary's balance check
    expect(within(panel).getAllByText(plain(toCents(books.summary.balance_check.debits_eur))).length).toBeGreaterThanOrEqual(2);
    expect(within(panel).getByText(/postings add up to both sides/)).toBeTruthy();
    // one row per account with postings, and its amounts open the account
    const rows = within(panel).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(lineage.accounts.length);
    const first = lineage.accounts[0];
    expect(within(rows[0]).getByText(new RegExp(`^${first.account} `))).toBeTruthy();
    expect(rows.length).toBeGreaterThan(5);
  });

  it('opens an account from its amount in the table', async () => {
    const books = await loadBooksOnce();
    const first = balanceLineage(books).accounts.find((a) => a.debits.cents > 0)!;
    await open({ kind: 'total', id: 'balanceDebits' }, 'tax_advisor');
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${first.name}, debit`) })[0]);
    expect(await screen.findByRole('heading', { name: `Where the balance of ${first.account} ${first.name} came from` })).toBeTruthy();
  });

  it('shows the finance lead account names without numbers', async () => {
    const books = await loadBooksOnce();
    const first = balanceLineage(books).accounts[0];
    await open({ kind: 'total', id: 'balanceCredits' }, 'finance_lead');
    const rows = within(screen.getByRole('dialog')).getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText(first.name!)).toBeTruthy();
    expect(within(rows[0]).queryByText(first.account)).toBeNull();
  });
});

describe('the lineage of a bank transaction', () => {
  const regex = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  it('shows the match, the statement row and the load', async () => {
    const books = await loadBooksOnce();
    const tx = books.bankTransactions.find((t) => t.match?.kind === 'full' && t.match.invoices.length === 1)!;
    const lineage = transactionLineage(books, tx.id)!;
    await open({ kind: 'transaction', id: tx.id });
    const panel = screen.getByRole('dialog');
    expect(within(panel).getByRole('heading', { name: `Where payment ${tx.id} came from` })).toBeTruthy();
    expect(within(panel).getAllByText(`Row ${tx.source.id} in ${tx.source.file}`).length).toBeGreaterThan(1);
    expect(within(panel).getByText(new RegExp(`^${tx.source.load}, bank statement`))).toBeTruthy();
    expect(within(panel).getAllByText(plain(lineage.amount.cents)).length).toBeGreaterThan(0);
    tab('Match');
    const matched = screen.getByRole('tabpanel');
    expect(within(matched).getByText('Paid an invoice in full')).toBeTruthy();
    const invoice = books.invoiceById.get(tx.match!.invoices[0])!;
    expect(within(matched).getByText(regex(invoice.id))).toBeTruthy();
    fireEvent.click(within(matched).getByRole('button', { name: new RegExp(`^Total of ${invoice.id},`) }));
    expect(await screen.findByRole('heading', { name: `Where ${invoice.id} came from` })).toBeTruthy();
  });

  it('says so when the engine could not match it', async () => {
    const books = await loadBooksOnce();
    const tx = books.bankTransactions.find((t) => t.match === null)!;
    await open({ kind: 'transaction', id: tx.id });
    tab('Match');
    expect(within(screen.getByRole('tabpanel')).getByText('Not matched to an invoice')).toBeTruthy();
  });

  it('shows the account a bank fee was booked to', async () => {
    const books = await loadBooksOnce();
    const fee = books.bankTransactions.find((t) => t.match?.kind === 'bank_fee' && t.match.account)!;
    const account = books.accountById.get(fee.match!.account!)!;
    await open({ kind: 'transaction', id: fee.id }, 'tax_advisor');
    tab('Match');
    const matched = screen.getByRole('tabpanel');
    expect(within(matched).getByText('Bank fee')).toBeTruthy();
    expect(within(matched).getByText(`${account.account} ${account.name}`)).toBeTruthy();
  });

  it('shows the counterparty and IBAN to the finance lead only', async () => {
    const books = await loadBooksOnce();
    const tx = books.bankTransactions.find((t) => t.counterparty_iban && t.counterparty_name)!;
    await open({ kind: 'transaction', id: tx.id }, 'finance_lead');
    expect(within(screen.getByRole('dialog')).queryByText(tx.counterparty_iban)).toBeNull();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Show / }));
    expect(within(screen.getByRole('dialog')).getByText(tx.counterparty_iban)).toBeTruthy();
    expect(within(screen.getByRole('dialog')).getByText(tx.counterparty_name)).toBeTruthy();
    for (const role of ['tax_advisor', 'owner']) {
      cleanup();
      await open({ kind: 'transaction', id: tx.id }, role);
      expect(within(screen.getByRole('dialog')).queryByText(tx.counterparty_iban), role).toBeNull();
      expect(within(screen.getByRole('dialog')).queryByText(tx.counterparty_name), role).toBeNull();
    }
  });

  it('is reached from a payment on an invoice', async () => {
    const books = await loadBooksOnce();
    const invoice = books.invoices.find((i) => books.bankTransactions.some((t) => t.match?.invoices.includes(i.id)))!;
    const tx = books.bankTransactions.find((t) => t.match?.invoices.includes(invoice.id))!;
    await open({ kind: 'invoice', id: invoice.id });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: new RegExp(`^Payment ${tx.id},`) }));
    expect(await screen.findByRole('heading', { name: `Where payment ${tx.id} came from` })).toBeTruthy();
  });
});

describe('the lineage of a finding', () => {
  it('lists the records the finding names, with their amounts, for each finding', async () => {
    const books = await loadBooksOnce();
    const findings = findWhileChecking(books);
    expect(findings.length).toBeGreaterThan(0);
    for (const finding of findings) {
      const lineage = findingLineage(books, finding.id)!;
      await open({ kind: 'finding', id: finding.id });
      const panel = screen.getByRole('dialog');
      expect(within(panel).getByRole('heading', { name: new RegExp(`^Where this came from: `) })).toBeTruthy();
      const buttons = within(panel).getAllByRole('button', { name: /^(Invoice|Payment) / });
      expect(buttons.length, finding.id).toBe(Math.min(lineage.records.length, 100));
      for (const amount of finding.amounts.slice(0, 3)) {
        expect(within(panel).getAllByText(money(amount.cents, amount.currency).replace(/\s/g, ' ')).length, finding.id).toBeGreaterThan(0);
      }
      cleanup();
    }
  });

  it('opens a record the finding names', async () => {
    const books = await loadBooksOnce();
    const finding = findWhileChecking(books).find((f) => f.kind === 'silentOverpayment')!;
    const id = finding.recordIds[0];
    await open({ kind: 'finding', id: finding.id });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: new RegExp(`^Invoice ${id},`) }));
    expect(await screen.findByRole('heading', { name: `Where ${id} came from` })).toBeTruthy();
  });
});

describe('closing, and what is not found', () => {
  it('closes on Esc and gives focus back to what opened it', async () => {
    const books = await loadBooksOnce();
    const opener = await open({ kind: 'invoice', id: books.invoices[0].id });
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(opener);
  });

  it('says so when the target is not in the books, instead of showing nothing', async () => {
    for (const target of [
      { kind: 'invoice', id: 'NO-SUCH-INVOICE' },
      { kind: 'transaction', id: 'NO-SUCH-TRANSACTION' },
      { kind: 'account', id: 'NO-SUCH-ACCOUNT' },
      { kind: 'finding', id: 'finding:nothing' },
    ] as const) {
      await open(target);
      expect(within(screen.getByRole('dialog')).getByText("We can't find this number"), target.kind).toBeTruthy();
      cleanup();
    }
    await open({ kind: 'something-else', id: 'x' } as unknown as LineageTarget);
    expect(within(screen.getByRole('dialog')).getByText("We can't find this number")).toBeTruthy();
    cleanup();
    await open({ kind: 'total', id: 'nothing' } as unknown as LineageTarget);
    expect(within(screen.getByRole('dialog')).getByText("We can't find this number")).toBeTruthy();
  });
});
