// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ProgressBar } from './ProgressBar';

afterEach(cleanup);

describe('ProgressBar', () => {
  it('is a progressbar with value, max and the label as its text', () => {
    render(<ProgressBar value={4} max={5} label="4 of 5 done" />);
    const bar = screen.getByRole('progressbar', { name: '4 of 5 done' });
    expect(bar.getAttribute('aria-valuenow')).toBe('4');
    expect(bar.getAttribute('aria-valuemax')).toBe('5');
    expect(bar.getAttribute('aria-valuetext')).toBe('4 of 5 done');
    expect(screen.getByText('4 of 5 done')).toBeTruthy();
  });

  it('keeps the value inside 0 and max', () => {
    render(<ProgressBar value={9} max={5} label="Done" />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('5');
  });

  it('can take its own accessible name and put the label above', () => {
    const { container } = render(<ProgressBar value={1} max={5} label="1 of 5" ariaLabel="Getting started" labelPosition="above" />);
    expect(screen.getByRole('progressbar', { name: 'Getting started' })).toBeTruthy();
    expect(container.querySelector('.ds-progress--above')).toBeTruthy();
  });
});
