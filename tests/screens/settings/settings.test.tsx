// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { loadBooksOnce, savedAs } from '../../app/helpers';

// Decisions 218 to 220: Settings, as a settings page: Company (company, language, people) and Connections.
const NORDLICHT = 'nordlicht';
const savedOf = (storage: ReturnType<typeof savedAs>): AppState => JSON.parse(storage.data[storageKey(NORDLICHT)]);
const finance = () => savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2], onboarded: true });

beforeEach(() => window.history.replaceState(null, '', '#/settings'));
afterEach(cleanup);

describe('Settings', () => {
  it('has the company, the language and the people as sections, and saves a change from the bar', async () => {
    const storage = finance();
    render(<App load={loadBooksOnce} storage={storage} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Company' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Language' })).toBeTruthy();
    const people = within(screen.getByRole('region', { name: 'People' }));
    expect((screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(people.getByDisplayValue('Michael Scott'), { target: { value: 'Michael Scott-Schmidt' } });
    expect(screen.getByText('You have unsaved changes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(savedOf(storage).company?.people.owner.name).toBe('Michael Scott-Schmidt'));
  });

  it('connects the mailbox (simulated) on the Connections page, and disconnects it again', async () => {
    const storage = finance();
    render(<App load={loadBooksOnce} storage={storage} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Connections' }));
    const mail = within(screen.getByRole('region', { name: 'E-mail' }));
    expect(screen.getByRole('region', { name: 'Bank account' })).toBeTruthy();
    fireEvent.click(mail.getByRole('button', { name: 'Connect' }));
    fireEvent.click(mail.getByRole('radio', { name: /Microsoft 365/ }));
    fireEvent.click(mail.getByRole('button', { name: 'Connect Microsoft 365' }));
    await waitFor(() => expect(savedOf(storage).mail).toMatchObject({ provider: 'microsoft', scopes: ['replies', 'invoices'] }));
    fireEvent.click(mail.getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(savedOf(storage).mail).toBeNull());
  });

  it('connects a bank through the demo Plaid flow: bank, sign in, account, done (decision 229)', async () => {
    const storage = finance();
    render(<App load={loadBooksOnce} storage={storage} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Connections' }));
    const bank = within(screen.getByRole('region', { name: 'Bank account' }));
    fireEvent.click(bank.getByRole('button', { name: 'Connect' }));
    fireEvent.click(bank.getByRole('radio', { name: /Online banking through Plaid/ }));
    fireEvent.click(bank.getByRole('button', { name: 'Connect' }));
    const flow = within(await screen.findByRole('dialog', { name: 'Choose your bank' }));
    fireEvent.click(flow.getByRole('radio', { name: /Sparkasse/ }));
    fireEvent.click(flow.getByRole('button', { name: 'Continue' }));
    // No password field: the bank's own page would open here.
    expect(document.querySelector('input[type=password]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue as if signed in' }));
    fireEvent.click(screen.getByRole('radio', { name: /Business account/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Connect this account' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
    await waitFor(() => expect(savedOf(storage).bankConnection).toMatchObject({ method: 'online', bank: 'Sparkasse', account: 'Business account ••4821' }));
    expect(bank.getByText('Sparkasse · Business account ••4821, through Plaid, read-only')).toBeTruthy();
  });

  it('adds a person with a role, saves them, and can remove them again (decision 230)', async () => {
    const storage = finance();
    render(<App load={loadBooksOnce} storage={storage} />);
    const people = within(await screen.findByRole('region', { name: 'People' }));
    fireEvent.click(people.getByRole('button', { name: 'Add person' }));
    const names = people.getAllByLabelText('Name') as HTMLInputElement[];
    const emails = people.getAllByLabelText('E-mail') as HTMLInputElement[];
    fireEvent.change(names[names.length - 1], { target: { value: 'Kevin Malone' } });
    fireEvent.change(emails[emails.length - 1], { target: { value: 'kevin.malone@kanzlei-martin.de' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(savedOf(storage).company?.people['tax_advisor#1']).toEqual({ name: 'Kevin Malone', email: 'kevin.malone@kanzlei-martin.de' }));
    fireEvent.click(people.getByRole('button', { name: 'Remove' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(savedOf(storage).company?.people['tax_advisor#1']).toBeUndefined());
  });
});

