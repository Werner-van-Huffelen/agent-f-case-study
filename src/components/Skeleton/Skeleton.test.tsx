// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

import { Skeleton } from './Skeleton';

describe('Skeleton', () => {
  it('renders the requested number of text lines and is hidden from screen readers', () => {
    const { container } = render(<Skeleton lines={3} />);
    expect(container.querySelectorAll('.ds-skeleton__shape')).toHaveLength(3);
    expect(container.querySelector('.ds-skeleton')!.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('.ds-skeleton__shape--short')).toHaveLength(1);
  });

  it('announces a label as a busy status', () => {
    render(<Skeleton variant="block" label="Loading" />);
    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-busy')).toBe('true');
    expect(status.textContent).toBe('Loading');
  });
});
