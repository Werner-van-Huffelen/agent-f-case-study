// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

import { Tooltip } from './Tooltip';

describe('Tooltip', () => {
  it('shows on focus, describes the trigger, and hides on blur', () => {
    render(<Tooltip content="Helpful"><button>Trigger</button></Tooltip>);
    const trigger = screen.getByRole('button', { name: 'Trigger' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(trigger);
    const tip = screen.getByRole('tooltip');
    expect(tip.textContent).toBe('Helpful');
    expect(trigger.getAttribute('aria-describedby')).toBe(tip.id);
    fireEvent.blur(trigger);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows on hover and dismisses with Esc', () => {
    render(<Tooltip content="Helpful"><button>Trigger</button></Tooltip>);
    const trigger = screen.getByRole('button');
    fireEvent.mouseEnter(trigger.parentElement!);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('keeps the child\'s own aria-describedby', () => {
    render(<Tooltip content="Helpful"><button aria-describedby="own">Trigger</button></Tooltip>);
    const trigger = screen.getByRole('button');
    fireEvent.focus(trigger);
    const ids = trigger.getAttribute('aria-describedby')!.split(' ');
    expect(ids).toContain('own');
    expect(ids).toContain(screen.getByRole('tooltip').id);
  });
});
