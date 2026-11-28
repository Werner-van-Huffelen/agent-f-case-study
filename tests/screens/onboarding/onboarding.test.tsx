// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import summary from '../../../engine-output/summary.json';
import { fakeStorage, loadBooksOnce, savedAs } from '../../app/helpers';

// Decision 146: the onboarding overlay over home, the first time someone who decides arrives.
const NORDLICHT = 'nordlicht';
const nf = new Intl.NumberFormat('de-DE');
const savedOf = (storage: ReturnType<typeof fakeStorage>): AppState => JSON.parse(storage.data[storageKey(NORDLICHT)]);
const reduced = () =>
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: query.includes('prefers-reduced-motion'), media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }),
  });

beforeEach(() => {
  window.history.replaceState(null, '', '#/home');
  reduced();
});
afterEach(cleanup);

const start = async (role = 'finance_lead') => {
  const storage = savedAs(NORDLICHT, { role, completed: [0], onboarded: false });
  render(<App load={loadBooksOnce} storage={storage} />);
  return storage;
};
const dialog = () => within(screen.getByRole('dialog'));
const click = (name: string | RegExp) => fireEvent.click(dialog().getByRole('button', { name }));

describe('the onboarding overlay', () => {
  it('opens over home for the finance lead with a welcome by name', async () => {
    await start();
    expect(await screen.findByRole('heading', { level: 2, name: 'Welcome, Dwight' })).toBeTruthy();
  });

  it('is not shown to the tax advisor', async () => {
    await start('tax_advisor');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('counts the records from the data, then shows the key figures', async () => {
    await start();
    await screen.findByRole('dialog');
    click("Let's go");
    const records = within(screen.getByRole('list', { name: 'Records that came over' }));
    expect(records.getByText('Bank transactions').nextElementSibling!.textContent).toBe(nf.format(summary.counts.bank_transactions_loaded));
    expect(records.getByText('Invoices').nextElementSibling!.textContent).toBe(nf.format(summary.counts.invoices_loaded));
    expect(screen.getByRole('list', { name: 'The loads, in order' })).toBeTruthy();
    click('Next');
    expect(dialog().getByRole('heading', { level: 2, name: 'Your key figures' })).toBeTruthy();
  });

  it('shows what is still open as a sum: receivables, minus the open credit notes, and payables (decision 227)', async () => {
    await start();
    await screen.findByRole('dialog');
    click("Let's go");
    click('Next');
    const open = within(dialog().getByRole('region', { name: 'Still open today' }));
    expect(open.getByText('Open receivables')).toBeTruthy();
    expect(open.getByText('Open credit notes')).toBeTruthy();
    expect(open.getByText('Receivables after credit notes')).toBeTruthy();
    expect(open.getByText(/Your tax advisor decides which figure counts/)).toBeTruthy();
    expect(open.getByText('Open payables')).toBeTruthy();
  });

  it('notes "Something seems off" for the tax advisor and moves on', async () => {
    const storage = await start();
    await screen.findByRole('dialog');
    click("Let's go");
    click('Next');
    click('Something seems off');
    expect(dialog().getByRole('button', { name: 'Note it and continue' }).hasAttribute('disabled')).toBe(true);
    fireEvent.change(dialog().getByLabelText('What looks off?'), { target: { value: 'Payables look low' } });
    click('Note it and continue');
    await waitFor(() => expect(savedOf(storage).quickCheck.figures).toMatchObject({ status: 'corrected', note: 'Payables look low' }));
    // The company details step is gone (decision 200): the e-mail step comes next.
    expect(dialog().getByRole('heading', { level: 2, name: 'Connect your e-mail' })).toBeTruthy();
  });

  it('connects the e-mail: the mailbox and what may be read (decision 199)', async () => {
    const storage = await start();
    await screen.findByRole('dialog');
    click("Let's go");
    click('Next');
    click('Looks alright');
    // Connect your e-mail (decision 199): pick the mailbox and what may be read; simulated, so nothing is sent.
    expect(dialog().getByRole('heading', { level: 2, name: 'Connect your e-mail' })).toBeTruthy();
    expect((dialog().getByRole('button', { name: 'Choose your mailbox' }) as HTMLButtonElement).disabled).toBe(true);
    // Bank statements are the bank step's (decision 223): the mailbox reads replies and invoices only.
    expect(dialog().queryByRole('checkbox', { name: /statements/i })).toBeNull();
    fireEvent.click(dialog().getByRole('radio', { name: /Microsoft 365/ }));
    click('Connect Microsoft 365');
    await waitFor(() => expect(savedOf(storage).mail).toMatchObject({ provider: 'microsoft', scopes: ['replies', 'invoices'] }));
    // Connect your bank follows (decision 217).
    expect(dialog().getByRole('heading', { level: 2, name: 'Connect your bank' })).toBeTruthy();
    click('Later');
    expect(dialog().getByRole('heading', { level: 2, name: "You're all set, Dwight" })).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'What is done' })).getByText('E-mail connected')).toBeTruthy();
  });

  it('connects the bank for the statements to come, and the hand-over reads its balances (decision 217)', async () => {
    const storage = await start();
    await screen.findByRole('dialog');
    click("Let's go");
    click('Next');
    click('Looks alright');
    click('Later');
    expect(dialog().getByRole('heading', { level: 2, name: 'Connect your bank' })).toBeTruthy();
    expect(dialog().getByText('Statements so far')).toBeTruthy();
    expect((dialog().getByRole('button', { name: 'Pick how to connect' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(dialog().getByRole('radio', { name: /^EBICS/ }));
    click('Connect your bank');
    await waitFor(() => expect(savedOf(storage).bankConnection).toMatchObject({ method: 'ebics' }));
    expect(savedOf(storage).handoverChecks.bank).toBeUndefined();
    expect(within(screen.getByRole('list', { name: 'What is done' })).getByText('Bank connected')).toBeTruthy();
  });

  it('ends with the things to review: Start review opens the review, and the overlay never comes back', async () => {
    const storage = await start();
    await screen.findByRole('dialog');
    click("Let's go");
    click('Next');
    click('Looks alright');
    click('Later');
    click('Later');
    expect(dialog().getByText('questions left, only you can answer').previousElementSibling!.textContent).toBe(nf.format(summary.counts.open_decisions));
    // What was done, as a checklist, and the first question waiting on the right.
    expect(screen.getByText('First up')).toBeTruthy();
    click(/^Start with the \d+ that matter most$/);
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/decisions/));
    expect(savedOf(storage)).toMatchObject({ onboarded: true });
    expect(savedOf(storage).completed).toEqual(expect.arrayContaining([1, 2]));
  });

  it('Skip for now lands on home without the overlay', async () => {
    await start();
    await screen.findByRole('dialog');
    click("Let's go");
    click('Next');
    click('Looks alright');
    click('Later');
    click('Later');
    click('Skip for now');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.location.hash).toBe('#/home');
  });
});

describe('home', () => {
  it('has no company details card (decision 216)', async () => {
    render(<App load={loadBooksOnce} storage={savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1] })} />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('region', { name: 'Your company details' })).toBeNull();
  });
});
