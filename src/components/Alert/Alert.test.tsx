// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

import { Alert } from './Alert';

describe('Alert', () => {
  it('renders title, body and action', () => {
    render(<Alert title="Heads up" action={<button>Fix</button>}>Body text</Alert>);
    expect(screen.getByText('Heads up')).toBeTruthy();
    expect(screen.getByText('Body text')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fix' })).toBeTruthy();
  });

  it('announces errors and warnings as alerts, others as status', () => {
    const { rerender } = render(<Alert variant="error" title="x" />);
    expect(screen.getByRole('alert').className).toContain('ds-alert--error');
    rerender(<Alert variant="warning" title="x" />);
    expect(screen.getByRole('alert')).toBeTruthy();
    rerender(<Alert variant="success" title="x" />);
    expect(screen.getByRole('status').className).toContain('ds-alert--success');
    rerender(<Alert variant="info" title="x" />);
    expect(screen.getByRole('status')).toBeTruthy();
  });
});
