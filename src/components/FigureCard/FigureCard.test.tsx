// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FigureCard } from './FigureCard';

afterEach(cleanup);

describe('FigureCard', () => {
  it('is not a button without onOpen', () => {
    render(<FigureCard label="Open receivables" cents={1250000} currency="EUR" locale="en-GB" context="From 14 invoices" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Open receivables')).toBeTruthy();
    expect(screen.getByText('From 14 invoices')).toBeTruthy();
    expect(document.body.textContent).toContain('€12,500.00');
  });

  it('is one button with label, value and context in its name when onOpen is given', () => {
    const onOpen = vi.fn();
    render(<FigureCard label="Open receivables" cents={1250000} currency="EUR" locale="en-GB" context="From 14 invoices" onOpen={onOpen} />);
    const button = screen.getByRole('button');
    expect(button.getAttribute('aria-label')).toContain('Open receivables');
    expect(button.getAttribute('aria-label')).toContain('€12,500.00');
    expect(button.getAttribute('aria-label')).toContain('From 14 invoices');
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('says in words when the figure is provisional', () => {
    render(<FigureCard label="Receivables" cents={100} currency="EUR" locale="en-GB" state="provisional" stateLabel="Depends on an open question" onOpen={() => {}} />);
    expect(screen.getByRole('button').getAttribute('aria-label')).toContain('Depends on an open question');
    expect(document.querySelector('.ds-figure--provisional')).toBeTruthy();
  });

  it('puts the icon in a tile, the figure large with its change beside it, and the label under it', () => {
    const { container } = render(<FigureCard label="Open invoices" icon={<svg />} count={839} change={{ label: '+72', tone: 'positive' }} />);
    const card = container.querySelector('.ds-figure')!;
    expect(Array.from(card.children).map((child) => child.className)).toEqual(['ds-figure__icon', 'ds-figure__row', 'ds-figure__label']);
    const row = card.querySelector('.ds-figure__row')!;
    expect(row.querySelector('.ds-figure__change--positive')!.textContent).toBe('+72');
    expect(card.querySelector('.ds-figure__label')!.textContent).toBe('Open invoices');
  });

  it('shows a plain count', () => {
    render(<FigureCard label="Questions for you" count={11} onOpen={() => {}} />);
    expect(screen.getByRole('button', { name: 'Questions for you, 11' })).toBeTruthy();
  });

  it('shows an unknown figure as unknown, never as zero', () => {
    render(<FigureCard label="Books balance" cents={null} currency="EUR" locale="en-GB" stateLabel="Unknown" />);
    expect(document.body.textContent).toContain('Unknown');
    expect(document.body.textContent).not.toContain('0.00');
  });
});
