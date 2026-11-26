// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

import { useState } from 'react';
import { Checkbox } from './Checkbox';

function Harness() {
  const [c, setC] = useState(false);
  return <Checkbox label="Accept" checked={c} onCheckedChange={setC} />;
}

describe('Checkbox', () => {
  it('renders with its label and toggles on click', () => {
    render(<Harness />);
    const box = screen.getByRole('checkbox', { name: 'Accept' }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    fireEvent.click(box);
    expect(box.checked).toBe(true);
  });

  it('sets the indeterminate state', () => {
    render(<Checkbox label="All" indeterminate />);
    expect((screen.getByRole('checkbox') as HTMLInputElement).indeterminate).toBe(true);
  });

  it('is disabled when asked and and is focusable otherwise', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Checkbox label="X" disabled onCheckedChange={onChange} />);
    expect((screen.getByRole('checkbox') as HTMLInputElement).disabled).toBe(true);
    rerender(<Checkbox label="X" onCheckedChange={onChange} />);
    screen.getByRole('checkbox').focus();
    expect(document.activeElement).toBe(screen.getByRole('checkbox'));
  });

  it('uses ariaLabel when there is no visible label', () => {
    render(<Checkbox ariaLabel="Select row" />);
    expect(screen.getByRole('checkbox', { name: 'Select row' })).toBeTruthy();
  });
});
