// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { markReviewIntroDue, takeReviewIntroDue } from '../../../src/screens/review/intro';
import { loadBooksOnce, savedAs } from '../../app/helpers';

// Decision 154: how the review works, the first time the review opens after the onboarding.
const NORDLICHT = 'nordlicht';
const savedOf = (storage: ReturnType<typeof savedAs>): AppState => JSON.parse(storage.data[storageKey(NORDLICHT)]);

beforeEach(() => {
  takeReviewIntroDue(); // start clean
  window.history.replaceState(null, '', '#/decisions');
});
afterEach(cleanup);

const open = async () => {
  const storage = savedAs(NORDLICHT, { role: 'finance_lead', completed: [0, 1, 2] });
  render(<App load={loadBooksOnce} storage={storage} />);
  await screen.findByRole('heading', { level: 1, name: 'To review' });
  return storage;
};
const intro = () => within(screen.getByRole('region', { name: 'How the review works' }));

describe('how the review works', () => {
  it('is not shown on an ordinary visit, but the header link opens it', async () => {
    await open();
    expect(screen.queryByRole('region', { name: 'How the review works' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'How the review works' }));
    expect(intro().getByRole('heading', { level: 2, name: 'How the review works' })).toBeTruthy();
  });

  it('opens once after the onboarding, then the conversation starts', async () => {
    markReviewIntroDue();
    await open();
    expect(intro().getByText('We sort them by what matters')).toBeTruthy();
    expect(screen.queryByRole('log')).toBeNull();
    for (let i = 0; i < 3; i++) fireEvent.click(intro().getByRole('button', { name: 'Next' }));
    fireEvent.click(intro().getByRole('button', { name: 'Start with the first question' }));
    expect(await screen.findByRole('log')).toBeTruthy();
    cleanup();
    await open();
    expect(screen.queryByRole('region', { name: 'How the review works' })).toBeNull();
  });

  it('explains each urgency with its real count', async () => {
    markReviewIntroDue();
    await open();
    fireEvent.click(intro().getByRole('radio', { name: /^Can wait/ }));
    expect(intro().getByText(/Small things, like rounding/)).toBeTruthy();
    expect(intro().getByRole('radio', { name: /^Can wait/ }).getAttribute('aria-checked')).toBe('true');
  });

  it('shows the first question with its evidence, and previews an answer without saving it', async () => {
    markReviewIntroDue();
    const storage = await open();
    fireEvent.click(intro().getByRole('button', { name: 'Next' }));
    fireEvent.click(intro().getByRole('button', { name: 'Show the evidence' }));
    expect(intro().getByText(/^Row \d+ of /)).toBeTruthy();
    fireEvent.click(intro().getByRole('button', { name: 'Next' }));
    fireEvent.click(intro().getByRole('radio', { name: 'Germany' }));
    expect(intro().getByText('Preview')).toBeTruthy();
    expect(intro().getByText(/undo any answer until you sign off/)).toBeTruthy();
    await waitFor(() => expect(Object.keys(savedOf(storage).decisions)).toHaveLength(0));
  });

  it('plays a real conversation: one invoice, its answer, then the same issue on the others', async () => {
    markReviewIntroDue();
    const storage = await open();
    fireEvent.click(intro().getByRole('button', { name: /Ask in your own words/ }));
    expect(intro().getByText(/^Invoice .+ the gross in the export is .+ off from net plus VAT/)).toBeTruthy();
    // The engine's suggestion is marked; answering it puts it in the thread.
    fireEvent.click(intro().getByRole('button', { name: /^Use net \+ VAT \(as booked now\)\s*Suggested$/ }));
    expect(intro().getByText(/^Done\. No change to the books\./)).toBeTruthy();
    expect(intro().getByText(/^I found 23 more invoices with the same difference/)).toBeTruthy();
    fireEvent.click(intro().getByRole('button', { name: 'Show 23 invoices' }));
    expect(intro().getByText('and 20 more')).toBeTruthy();
    fireEvent.click(intro().getByRole('button', { name: 'Same answer for all 23' }));
    expect(intro().getByText(/^Done\. All 23 use/)).toBeTruthy();
    // A demo: nothing is recorded.
    await waitFor(() => expect(Object.keys(savedOf(storage).decisions)).toHaveLength(0));
    fireEvent.click(intro().getByRole('button', { name: 'Play again' }));
    expect(intro().queryByText(/^I found 23 more/)).toBeNull();
  });

  it('can be skipped', async () => {
    markReviewIntroDue();
    await open();
    fireEvent.click(intro().getByRole('button', { name: 'Skip the intro' }));
    expect(await screen.findByRole('log')).toBeTruthy();
  });
});
