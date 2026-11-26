// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Amount } from './Amount';
import { Tooltip } from '../Tooltip';

afterEach(cleanup);

const NBSP = /\s/g;
const norm = (s: string | null) => (s ?? '').replace(NBSP, ' ');

describe('Amount', () => {
  it('formats de-DE with the currency', () => {
    const { container } = render(<Amount cents={2492918308} currency="EUR" locale="de-DE" />);
    expect(norm(container.textContent)).toBe('24.929.183,08 €');
  });

  it('formats en-GB with the currency', () => {
    const { container } = render(<Amount cents={-56094033} currency="EUR" locale="en-GB" />);
    const text = norm(container.textContent);
    expect(text).toContain('560,940.33');
    expect(text).toContain('€');
    expect(text).toContain('-');
  });

  it('is plain text without onOpen and a button with it', () => {
    const { rerender } = render(<Amount cents={100} currency="EUR" locale="en-GB" />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<Amount cents={100} currency="EUR" locale="en-GB" onOpen={() => {}} label="Open receivables" />);
    expect(screen.getByRole('button', { name: /^Open receivables/ })).toBeTruthy();
  });

  it('the button name holds the label, the formatted value and the state label', () => {
    render(
      <Amount cents={1250000} currency="EUR" locale="en-GB" state="provisional"
        stateLabel="provisional" onOpen={() => {}} label="Open receivables" />,
    );
    const button = screen.getByRole('button');
    expect(norm(button.getAttribute('aria-label'))).toBe('Open receivables, €12,500.00, provisional');
    expect(screen.getByRole('button', { name: 'Open receivables, €12,500.00, provisional' })).toBe(button);
  });

  it('the button name for a final amount has no state part, and for unknown has no value', () => {
    const { rerender } = render(
      <Amount cents={1250000} currency="EUR" locale="en-GB" onOpen={() => {}} label="Open receivables" />,
    );
    expect(norm(screen.getByRole('button').getAttribute('aria-label'))).toBe('Open receivables, €12,500.00');
    rerender(
      <Amount cents={null} currency="EUR" locale="en-GB" stateLabel="No value" onOpen={() => {}} label="Open receivables" />,
    );
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe('Open receivables, No value');
  });

  // jsdom does not turn Enter and Space into clicks, and a test that fires only a click proves nothing
  // about the keyboard. So this asserts what makes the keyboard work: a native, focusable <button
  // type="button"> (browsers fire click for Enter and Space on it), and that onOpen fires on click.
  it('is a native focusable button that calls onOpen', () => {
    const onOpen = vi.fn();
    render(<Amount cents={100} currency="EUR" locale="en-GB" onOpen={onOpen} label="Open" />);
    const button = screen.getByRole('button');
    button.focus();
    expect(document.activeElement).toBe(button);
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('tabindex')).toBeNull();
    fireEvent.keyDown(button, { key: 'Enter' });
    expect(onOpen).not.toHaveBeenCalled(); // no custom key handler: the browser does the click
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('never shows 0 for unknown, and shows a dash with its label', () => {
    const { container } = render(
      <Amount cents={null} currency="EUR" locale="en-GB" state="unknown" stateLabel="No value" />,
    );
    expect(container.textContent).not.toMatch(/0/);
    expect(container.textContent).toContain('–');
    expect(screen.getByText('No value')).toBeTruthy();
  });

  it('treats null cents as unknown even when state is final, and zero cents as 0', () => {
    const { container, rerender } = render(<Amount cents={null} currency="EUR" locale="en-GB" stateLabel="No value" />);
    expect(container.textContent).not.toMatch(/0/);
    expect(container.querySelector('.ds-amount--unknown')).toBeTruthy();
    rerender(<Amount cents={0} currency="EUR" locale="en-GB" />);
    expect(container.textContent).toMatch(/0\.00/);
  });

  it('provisional exposes its label and keeps the value', () => {
    const { container } = render(
      <Amount cents={12345} currency="EUR" locale="en-GB" state="provisional" stateLabel="Depends on an open question" />,
    );
    expect(screen.getByText('Depends on an open question')).toBeTruthy();
    expect(container.querySelector('.ds-amount--provisional')).toBeTruthy();
    expect(norm(container.textContent)).toContain('123.45');
  });

  it('aligns to the end (block, full width) by default and to the start (inline) on request', () => {
    const { container, rerender } = render(<Amount cents={1} currency="EUR" locale="en-GB" />);
    expect(container.querySelector('.ds-amount--end')).toBeTruthy();
    rerender(<Amount cents={1} currency="EUR" locale="en-GB" align="start" />);
    expect(container.querySelector('.ds-amount--start')).toBeTruthy();
    expect(container.querySelector('.ds-amount--end')).toBeNull();
    const css = readFileSync(join(process.cwd(), 'src/components/Amount/Amount.css'), 'utf8');
    expect(css).toMatch(/\.ds-amount--end\s*{[^}]*display:\s*block[^}]*width:\s*100%/);
    expect(css).toMatch(/\.ds-amount--start\s*{[^}]*display:\s*inline-block/);
  });

  it('an invalid currency renders the unknown state with its text instead of throwing', () => {
    const { container } = render(<Amount cents={100} currency="XX" locale="en-GB" stateLabel="No value" />);
    expect(container.querySelector('.ds-amount--unknown')).toBeTruthy();
    expect(container.textContent).toContain('–');
    expect(screen.getByText('No value')).toBeTruthy();
  });

  it('an unknown amount must carry a stateLabel (type level), and always shows it', () => {
    // @ts-expect-error cents null without a stateLabel
    const a = <Amount cents={null} currency="EUR" locale="en-GB" />;
    // @ts-expect-error state unknown without a stateLabel
    const b = <Amount cents={5} state="unknown" currency="EUR" locale="en-GB" />;
    void a;
    void b;
    render(<Amount cents={null} currency="EUR" locale="en-GB" stateLabel="Not in the data" />);
    expect(screen.getByText('Not in the data')).toBeTruthy();
  });

  it('forwards aria props to its root, and a Tooltip merges its description with them', () => {
    const { container } = render(
      <Tooltip content="More">
        <Amount cents={100} currency="EUR" locale="en-GB" aria-describedby="own" aria-live="polite" />
      </Tooltip>,
    );
    const root = container.querySelector('.ds-amount')!;
    expect(root.getAttribute('aria-live')).toBe('polite');
    expect(root.getAttribute('aria-describedby')).toContain('own');
  });
});
