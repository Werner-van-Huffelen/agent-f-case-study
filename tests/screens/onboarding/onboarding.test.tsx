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
    expect(dialog().getByRole('heading', { level: 2, name: 'Your company details' })).toBeTruthy();
  });

  it('switches the whole UI to German from the company details, and saves the people', async () => {
    const storage = await start();
    await screen.findByRole('dialog');
    click("Let's go");
    click('Next');
    click('Looks alright');
    // The form, not the preview beside it: the person signed in is marked, each person opens from the icon at the end of the row.
    const form = within(document.querySelector('.ds-ob__left') as HTMLElement);
    expect(form.getByText('Angela Martin')).toBeTruthy();
    expect(form.getByText('Dwight Schrute').textContent).toContain('(You)');
    fireEvent.click(dialog().getByRole('radio', { name: 'Deutsch' }));
    await waitFor(() => expect(savedOf(storage).language).toBe('de'));
    expect(document.documentElement.lang).toBe('de');
    // German now: the save button says so; back to English for the rest of the test.
    expect(dialog().getByRole('button', { name: 'Speichern und weiter' })).toBeTruthy();
    fireEvent.click(dialog().getByRole('radio', { name: 'English' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Edit Michael Scott' }));
    fireEvent.change(dialog().getByDisplayValue('Michael Scott'), { target: { value: 'Michael Scott-Schmidt' } });
    click('Save and continue');
    await waitFor(() => expect(savedOf(storage).company?.people.owner.name).toBe('Michael Scott-Schmidt'));
    expect(dialog().getByRole('heading', { level: 2, name: "You're all set, Dwight" })).toBeTruthy();
  });

  it('ends with the things to review: Start review opens the review, and the overlay never comes back', async () => {
    const storage = await start();
    await screen.findByRole('dialog');
    click("Let's go");
    click('Next');
    click('Looks alright');
    click('Save and continue');
    expect(dialog().getByText('questions left, only you can answer').previousElementSibling!.textContent).toBe(nf.format(summary.counts.open_decisions));
    // What was done, as a checklist, and the first question waiting on the right.
    expect(within(screen.getByRole('list', { name: 'What is done' })).getByText('Company details saved')).toBeTruthy();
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
    click('Save and continue');
    click('Skip for now');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.location.hash).toBe('#/home');
  });
});

describe('your company details on home', () => {
  it('saves with Looks right and thanks with confetti, Next up: Review your books', async () => {
    const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1] });
    render(<App load={loadBooksOnce} storage={storage} />);
    const card = within(await screen.findByRole('region', { name: 'Your company details' }));
    expect(card.getByText('Angela Martin')).toBeTruthy();
    expect(card.getByText('Michael Scott')).toBeTruthy();
    fireEvent.click(card.getByRole('button', { name: 'Looks right' }));
    const thanks = within(await screen.findByRole('dialog', { name: 'Thank you for choosing Agent F' }));
    expect(thanks.getByText(/You can always change these in the company settings/)).toBeTruthy();
    expect(thanks.getByText(/Review your books/)).toBeTruthy();
    expect(document.querySelector('.ds-confetti')).toBeTruthy();
    fireEvent.click(thanks.getByRole('button', { name: 'Start review' }));
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/decisions/));
    expect(savedOf(storage).company?.savedAt).toBeTruthy();
  });

  it('hides e-mail addresses from the tax advisor', async () => {
    render(<App load={loadBooksOnce} storage={savedAs(NORDLICHT, { role: 'tax_advisor', completed: [0, 1] })} />);
    const card = await screen.findByRole('region', { name: 'Your company details' });
    expect(card.textContent).toContain('Angela Martin');
    expect(card.textContent).not.toMatch(/@/);
    expect(within(card).queryByRole('button', { name: 'Looks right' })).toBeNull();
  });
});
