import { act, render, screen } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { formatMoney } from '../../../src/data/money';
import { loadProfile } from '../../../src/profile';
import { loadBooksOnce, savedAs } from '../../app/helpers';

export const NORDLICHT = 'nordlicht';
export const profile = loadProfile(NORDLICHT);

/** Money as the screen writes it, with its spaces made plain. */
export const money = (cents: number, currency = 'EUR') => normal(formatMoney(cents, currency, profile.locale));
export const normal = (text: string) => text.replace(/\s/g, ' ');

export const nf = new Intl.NumberFormat(profile.locale);
export const books = () => loadBooksOnce();

/** Opens one of the books screens in the whole app, as a role, and waits for its title. */
export async function openScreen(hash: string, role: string, title: string, extra: Parameters<typeof savedAs>[1] = {}, customer = NORDLICHT) {
  // The books are built once per file and before the wait starts, so a slow first build can't use up the wait for the screen.
  await loadBooksOnce();
  window.history.replaceState(null, '', `/?customer=${customer}${hash}`);
  const storage = savedAs(customer, { role, completed: [0, 1, 2, 3], step: 3, ...extra });
  render(<App load={loadBooksOnce} storage={storage} />);
  await screen.findByRole('heading', { level: 1, name: title });
  // The books arrive outside any act(), so React commits the screen but may still hold its effects back (under load it
  // yields after the render). Until they run, the screen isn't subscribed to the filter stores: a click or a typed search
  // then changes the store with nobody listening, and the table keeps showing the unfiltered rows. Let them run first.
  await act(async () => {});
  return storage;
}

/** The count and the totals under the table. */
export const totals = () => normal(document.querySelector('.ds-list__totals')?.textContent ?? '');
