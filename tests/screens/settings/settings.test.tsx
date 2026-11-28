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
});
