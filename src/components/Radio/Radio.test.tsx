// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RadioGroup } from './RadioGroup';

afterEach(cleanup);

const items = [
  { value: 'a', label: 'Germany' },
  { value: 'b', label: 'Austria' },
];

describe('RadioGroup', () => {
  it('keeps a real radio per card that works for keyboard and screen readers', () => {
    const onChange = vi.fn();
    render(<RadioGroup name="x" type="icon-card" items={items} onChange={onChange} />);
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    fireEvent.click(screen.getByRole('radio', { name: 'Austria' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('lets the native radio cover its whole card, so it never sits behind it and blocks clicks', () => {
    // jsdom does no layout, so the rule itself is checked: the card is the positioning parent and the input fills it.
    const css = readFileSync(resolve(__dirname, 'Radio.css'), 'utf8');
    const rule = (selector: string) => css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
    expect(rule('.ds-radio-item')).toMatch(/position:\s*relative/);
    expect(rule('.ds-radio-item__native')).toMatch(/inset:\s*0/);
    expect(rule('.ds-radio-item__native')).not.toMatch(/clip|1px/);
  });
});
