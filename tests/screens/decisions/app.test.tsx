// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { copy, goTo, saved } from './helpers';
import { loadBooksOnce, savedAs } from '../../app/helpers';

beforeEach(() => goTo(''));
afterEach(cleanup);

describe('the decisions screen in the app', () => {
  it('opens from the sidebar, answers a group, and the sidebar count follows', async () => {
    const storage = savedAs('nordlicht', { role: 'finance_lead', completed: [0, 1, 2] });
    goTo('#/home');
    render(<App load={loadBooksOnce} storage={storage} />);
    const sidebar = within(await screen.findByRole('complementary', { name: 'Sidebar navigation' }));
    fireEvent.click(sidebar.getByRole('button', { name: /^To review/ }));
    expect(await screen.findByRole('heading', { level: 1, name: copy('shell.nav.review') })).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${copy('decisions.focus.start', { category: '' }).trim()}`) }));
    expect(window.location.hash).toMatch(/^#\/decisions\//);
    expect(await screen.findByRole('button', { name: copy('decisions.detail.back') })).toBeTruthy(); // the back link replaces the breadcrumb

    // Missing country: one question, answered at once.
    fireEvent.click(await screen.findByRole('radio', { name: /germany/i }));
    fireEvent.click(await screen.findByRole('button', { name: copy('decisions.confirm') }));
    await waitFor(() => expect(Object.keys(saved(storage).decisions)).toHaveLength(1));
    expect(sidebar.getByRole('button', { name: /^To review/ }).textContent).toContain('1 do now');
  });

  it('gives the tax advisor the decision record', async () => {
    goTo('#/decisions');
    render(<App load={loadBooksOnce} storage={savedAs('nordlicht', { role: 'tax_advisor', completed: [0, 1, 2] })} />);
    expect(await screen.findByRole('heading', { level: 1, name: copy('shell.nav.record') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Start with/ })).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
  });
});
