import { configure, render, screen } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { formatMoney } from '../../../src/data/money';
import { loadProfile } from '../../../src/profile';
import { loadBooksOnce, savedAs } from '../../app/helpers';

// Mounting the whole app on the real books is real work (0.1 to 0.5 s alone, and a test file may mount it a
// dozen times). Testing Library waits 1 s by default, only twice what a quiet machine needs, so under parallel
// load the wait ran out before the screen did. The waits end as soon as the screen is there; this is only the ceiling.
configure({ asyncUtilTimeout: 10000 });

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
  return storage;
}

/** The count and the totals under the table. */
export const totals = () => normal(document.querySelector('.ds-list__totals')?.textContent ?? '');
