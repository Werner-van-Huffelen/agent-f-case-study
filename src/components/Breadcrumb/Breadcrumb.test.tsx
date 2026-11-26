// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

import { Breadcrumb } from './Breadcrumb';

describe('Breadcrumb', () => {
  it('makes every step but the last a button; the last is the current page', () => {
    const onClick = vi.fn();
    render(
      <Breadcrumb
        ariaLabel="Path"
        items={[
          { key: '1', label: 'Total', onClick },
          { key: '2', label: 'Partner', onClick },
          { key: '3', label: 'Invoice' },
        ]}
      />,
    );
    expect(screen.getByRole('navigation', { name: 'Path' })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.getByText('Invoice').getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('button', { name: 'Partner' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
