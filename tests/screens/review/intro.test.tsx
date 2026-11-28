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

  it('shows the chat as a conversation: suggested questions get answers from the data', async () => {
    markReviewIntroDue();
    await open();
    fireEvent.click(intro().getByRole('button', { name: /Ask in your own words/ }));
    expect(intro().getByText('Your answer')).toBeTruthy();
    fireEvent.click(intro().getByRole('button', { name: 'Can I answer similar ones in one go?' }));
    expect(intro().getByText(/^Yes\. \d+ questions share one suggested answer/)).toBeTruthy();
    fireEvent.click(intro().getByRole('button', { name: 'What changes in my books?' }));
    expect(intro().getByText(/^If you answer Germany: /)).toBeTruthy();
    // An asked question leaves the suggestions.
    expect(intro().queryByRole('button', { name: 'What changes in my books?' })).toBeNull();
  });

  it('can be skipped', async () => {
    markReviewIntroDue();
    await open();
    fireEvent.click(intro().getByRole('button', { name: 'Skip the intro' }));
    expect(await screen.findByRole('log')).toBeTruthy();
  });
});
