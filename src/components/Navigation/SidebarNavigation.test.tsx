// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { SidebarNavigation } from './SidebarNavigation';

afterEach(cleanup);

describe('SidebarNavigation sections', () => {
  const items = [
    { key: 'home', label: 'Home' },
    { key: 'invoices', label: 'Invoices', section: 'Books' },
    { key: 'bank', label: 'Bank', section: 'Books' },
    { key: 'customers', label: 'Customers', section: 'Contacts' },
  ];

  it('groups the items of a section under a named group with a heading', () => {
    render(<SidebarNavigation items={items} />);
    const books = screen.getByRole('group', { name: 'Books' });
    expect(within(books).getAllByRole('button').map((b) => b.textContent)).toEqual(['Invoices', 'Bank']);
    expect(within(screen.getByRole('group', { name: 'Contacts' })).getAllByRole('button')).toHaveLength(1);
    expect(screen.getAllByRole('group')).toHaveLength(2);
    expect(within(books).getByText('Books').className).toContain('ds-sidebar__section-heading');
  });

  it('leaves items without a section outside any group', () => {
    render(<SidebarNavigation items={items} />);
    const home = screen.getByRole('button', { name: 'Home' });
    expect(home.closest('[role="group"]')).toBeNull();
  });

  it('makes the heading not focusable', () => {
    render(<SidebarNavigation items={items} />);
    const heading = screen.getByRole('group', { name: 'Books' }).querySelector('.ds-sidebar__section-heading')!;
    expect(heading.getAttribute('tabindex')).toBeNull();
    expect(heading.tagName).not.toBe('BUTTON');
  });

  it('renders as before when no item has a section', () => {
    render(<SidebarNavigation items={[{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]} />);
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });
});
