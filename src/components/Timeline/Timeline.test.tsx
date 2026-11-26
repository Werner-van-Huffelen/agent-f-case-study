// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

import { Timeline } from './Timeline';

const steps = [
  { key: '1', title: 'Load 1', status: 'done' as const, statusLabel: 'Done' },
  { key: '2', title: 'Load 2', status: 'failed' as const, statusLabel: 'Failed' },
  { key: '3', title: 'Load 3', status: 'done' as const, statusLabel: 'Done' },
  { key: '4', title: 'Load 4', status: 'running' as const, statusLabel: 'Running' },
  { key: '5', title: 'Check', status: 'waiting' as const, statusLabel: 'Waiting' },
];

describe('Timeline', () => {
  it('shows every step in order, with the status in words', () => {
    render(<Timeline steps={steps} ariaLabel="Loads" />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(items[1].textContent).toContain('Failed');
    expect(items[3].textContent).toContain('Running');
  });

  it('keeps a failed step visible after a later step succeeds', () => {
    render(<Timeline steps={steps} ariaLabel="Loads" />);
    const failed = screen.getByText('Load 2').closest('li')!;
    expect(failed.className).toContain('ds-timeline__step--failed');
    expect(screen.getByText('Load 3').closest('li')!.className).toContain('ds-timeline__step--done');
  });
});
