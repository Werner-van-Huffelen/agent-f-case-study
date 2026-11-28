// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { copy, renderDecisions } from '../decisions/helpers';

// Decision 176: Your changes, a second tab on the review with everything the review changed, each easy to take back.
afterEach(cleanup);

const added = [
  { id: 'a1', kind: 'supplier' as const, name: 'Alpha Test GmbH', file: 'lieferanten.csv', demo: false, fields: { Name: 'Alpha Test GmbH' }, by: 'finance_lead', at: '2026-11-28T10:00:00.000Z' },
  { id: 'a2', kind: 'invoice' as const, name: 'RE-2026-118', file: 'RE-2026-118.pdf', demo: true, fields: {}, by: 'finance_lead', at: '2026-11-28T10:00:00.000Z' },
];
const rules = [{ kind: 'classification' as const, description: 'Beispiel', option: 'x', label: '6837 Test', by: 'finance_lead', at: '2026-11-28T10:00:00.000Z' }];

describe('Your changes', () => {
  it('says nothing changed yet when nothing did', async () => {
    renderDecisions();
    fireEvent.click(await screen.findByRole('tab', { name: copy('changes.tab.changes', { count: 0 }) }));
    expect(screen.getByText(copy('changes.empty.title'))).toBeTruthy();
    // The way back to the conversation.
    fireEvent.click(screen.getByRole('button', { name: copy('changes.empty.back') }));
    expect(screen.getByRole('tab', { name: copy('changes.tab.conversation') }).getAttribute('aria-selected')).toBe('true');
  });

  it('lists added records with Demo where read as an example, and removes them and rules', async () => {
    renderDecisions({ state: { added, rules } as never });
    fireEvent.click(await screen.findByRole('tab', { name: copy('changes.tab.changes', { count: 3 }) }));
    const list = screen.getByRole('region', { name: copy('changes.added') });
    expect(within(list).getByText('Alpha Test GmbH')).toBeTruthy();
    expect(within(list).getAllByText(copy('upload.demo'))).toHaveLength(1);
    fireEvent.click(within(list).getAllByRole('button', { name: copy('changes.added.remove') })[0]);
    expect(within(screen.getByRole('region', { name: copy('changes.added') })).queryByText('Alpha Test GmbH')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: copy('changes.rule.remove') }));
    expect(screen.queryByRole('region', { name: copy('changes.rules') })).toBeNull();
    expect(screen.getByRole('tab', { name: copy('changes.tab.changes', { count: 1 }) })).toBeTruthy();
  });

  it('filters the list by the cards on top, and shows everything again on a second click (decision 192)', async () => {
    renderDecisions({ state: { added, rules } as never });
    fireEvent.click(await screen.findByRole('tab', { name: copy('changes.tab.changes', { count: 3 }) }));
    const card = screen.getByRole('button', { name: new RegExp(copy('changes.stat.rules')) });
    fireEvent.click(card);
    expect(card.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('region', { name: copy('changes.rules') })).toBeTruthy();
    expect(screen.queryByRole('region', { name: copy('changes.added') })).toBeNull();
    fireEvent.click(card);
    expect(screen.getByRole('region', { name: copy('changes.added') })).toBeTruthy();
    // A card with nothing behind it can't be chosen.
    expect((screen.getByRole('button', { name: new RegExp(copy('changes.stat.open')) }) as HTMLButtonElement).disabled).toBe(true);
  });
});
