// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { loadBooksOnce } from '../../app/helpers';
import { renderDecisions } from '../decisions/helpers';
import { storageKey } from '../../../src/app/state';

// Decision 225: after the last answer, one question: how easy was the migration, 1 to 10. Kept as a success metric.
afterEach(cleanup);

describe('the ease question', () => {
  it('asks once everything is answered, records the score, and says thank you', async () => {
    const books = await loadBooksOnce();
    const decisions = Object.fromEntries(books.decisions.map((d) => [d.id, { option: d.options[0].id, by: 'finance_lead', at: '2026-11-28T10:00:00.000Z' }]));
    const { storage } = renderDecisions({ state: { decisions } });
    const scale = within(await screen.findByRole('radiogroup', { name: 'How easy was it to complete the migration?' }));
    expect(scale.getAllByRole('radio')).toHaveLength(10);
    fireEvent.click(scale.getByRole('radio', { name: '8' }));
    expect(await screen.findByText('Thank you. This helps us make the next migration easier.')).toBeTruthy();
    await waitFor(() => expect(JSON.parse(storage.data[storageKey('nordlicht')]).ease).toMatchObject({ score: 8, by: 'finance_lead' }));
    expect(scale.getByRole('radio', { name: '8' }).getAttribute('aria-checked')).toBe('true');
  });
});
