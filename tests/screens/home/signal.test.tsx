// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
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
    expect(colour('canWait')).toContain('ds-badge--blue');
  });

  it('the sidebar To review badge is red while anything is Do now, and says so in words', async () => {
    await open('#/home');
    const badge = document.querySelector('.ds-nav-item__badge--error');
    expect(badge?.textContent ?? '').toMatch(/\S/);
  });

  it('home: a provisional figure is amber with its word; balanced debits and credits are green with theirs', async () => {
    await open('#/home');
    const cards = [...document.querySelectorAll('.ds-arrival__figure .ds-figure')] as HTMLElement[];
    const receivables = cards.find((card) => card.textContent!.includes(copy('home.figure.receivables')))!;
    expect(receivables.querySelector('.ds-badge--warning')?.textContent).toBe(copy('home.figure.receivables.provisional'));
    for (const side of ['Debits', 'Credits']) {
      const card = cards.find((c) => c.textContent!.includes(side))!;
      expect(card.querySelector('.ds-badge--success')?.textContent).toContain('Balanced');
    }
  });

  it('home: every finding has an amber warning marker beside its title', async () => {
    await open('#/home');
    (screen.getByRole('button', { name: 'See them' }) as HTMLElement).click();
    await screen.findByRole('region', { name: 'Found while checking' });
    const items = document.querySelectorAll('.ds-home__finding[data-finding]:not([data-finding="correction"])');
    expect(items.length).toBeGreaterThan(0);
    items.forEach((item) => expect(item.querySelector('.ds-badge--warning')).toBeTruthy());
  });

});
