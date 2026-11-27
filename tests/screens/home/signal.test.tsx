// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { App } from '../../../src/app/App';
import { loadBooksOnce, savedAs } from '../../app/helpers';
import { copy, renderDecisions } from '../decisions/helpers';

// Q5: the signal colours. Each one comes with its words, and the colour follows the urgency.

const open = async (hash: string, completed: number[] = [0, 1]) => {
  window.history.replaceState(null, '', hash);
  render(<App load={loadBooksOnce} storage={savedAs('nordlicht', { role: 'finance_lead', completed })} />);
  await screen.findByRole('heading', { level: 1 });
};

afterEach(cleanup);
beforeEach(() => window.history.replaceState(null, '', '#/home'));

describe('signal colours (Q5)', () => {
  it('the review briefing colours each urgency with its words: Do now red, Next amber, Can wait grey', async () => {
    const { container } = renderDecisions();
    await screen.findByText(copy('review.briefing.lead', { count: 168 }));
    const colour = (label: string) => {
      const badge = Array.from(container.querySelectorAll('.ds-badge')).find((b) => b.textContent === copy(`urgency.label.${label}`));
      return badge?.className ?? '';
    };
    expect(colour('doNow')).toContain('ds-badge--error');
    expect(colour('next')).toContain('ds-badge--warning');
    expect(colour('canWait')).toContain('ds-badge--gray');
  });

  it('the sidebar To review badge is red while anything is Do now, and says so in words', async () => {
    await open('#/home');
    const badge = document.querySelector('.ds-nav-item__badge--error');
    expect(badge?.textContent ?? '').toMatch(/\S/);
  });

  it('home: the next step shows its urgency, the books-balance card is green with a word, a provisional figure is amber with a word', async () => {
    await open('#/home');
    expect(within(document.querySelector('.ds-home__signal') as HTMLElement).getByText(copy('urgency.label.doNow')).closest('.ds-badge')!.className).toContain('ds-badge--error');
    const figures = document.querySelector('.ds-home__figures') as HTMLElement;
    const provisional = figures.querySelector('.ds-badge--warning');
    expect(provisional?.textContent).toBe(copy('home.figure.receivables.provisional'));
    const balance = within(figures).getByRole('button', { name: /^Books balance/ });
    expect(balance.querySelector('.ds-badge--success')?.textContent).toBe(copy('home.figure.balance.ok'));
  });

  it('home: every finding has an amber warning marker beside its title', async () => {
    await open('#/home');
    const items = document.querySelectorAll('.ds-home__finding[data-finding]:not([data-finding="correction"])');
    expect(items.length).toBeGreaterThan(0);
    items.forEach((item) => expect(item.querySelector('.ds-badge--warning')).toBeTruthy());
  });

  it('arrival: the topic figures take the urgency colour and keep their labels', async () => {
    await open('#/arrival', [0, 1, 2]);
    const topic = (key: string) => document.querySelector(`.ds-arrival__figure--${key} .ds-figure`) as HTMLElement;
    expect(topic('doNow').className).toContain('ds-figure--error');
    expect(topic('next').className).toContain('ds-figure--warning');
    expect(topic('canWait').className).toContain('ds-figure--gray');
    expect(topic('doNow').textContent).toContain(copy('arrival.topics.doNow'));
  });
});
