// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

describe('SidebarNavigation collapsed', () => {
  const items = [
    { key: 'home', label: 'Home', icon: <span>i</span> },
    { key: 'review', label: 'To review', icon: <span>i</span>, badge: '3 to do first', compactBadge: 3 },
    { key: 'books', label: 'Invoices', icon: <span>i</span>, section: 'Books', badge: 'open' },
  ];

  it('shows labelled icon buttons with a small count, a dot without one, and no section headings', () => {
    const { container } = render(<SidebarNavigation collapsed items={items} />);
    expect(screen.getByRole('button', { name: 'To review, 3 to do first' }).querySelector('.ds-nav-item__rail-badge')!.textContent).toBe('3');
    expect(screen.getByRole('button', { name: 'Invoices, open' }).querySelector('.ds-nav-item__rail-dot')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(container.querySelector('.ds-sidebar--collapsed')).toBeTruthy();
  });

  it('shows the label as a tooltip on focus', () => {
    render(<SidebarNavigation collapsed items={items} />);
    fireEvent.focus(screen.getByRole('button', { name: 'Home' }));
    expect(screen.getByRole('tooltip', { name: 'Home' })).toBeTruthy();
  });

  it('has a collapse button that reports the new state', () => {
    const onChange = vi.fn();
    const { rerender } = render(<SidebarNavigation items={items} onCollapsedChange={onChange} collapseLabel="Collapse the menu" />);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse the menu' }));
    expect(onChange).toHaveBeenLastCalledWith(true);
    rerender(<SidebarNavigation collapsed items={items} onCollapsedChange={onChange} collapseLabel="Expand the menu" />);
    fireEvent.click(screen.getByRole('button', { name: 'Expand the menu' }));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });
});

describe('SidebarNavigation item action', () => {
  it('puts a small second button beside an item, outside the item button', () => {
    let pressed = 0;
    render(
      <SidebarNavigation
        items={[{ key: 'a', label: 'Saved', action: { label: 'Remove Saved', icon: <span>x</span>, onPress: () => (pressed += 1) } }]}
        currentKey="none"
        onItemClick={() => undefined}
      />,
    );
    const remove = screen.getByRole('button', { name: 'Remove Saved' });
    expect(screen.getByRole('button', { name: 'Saved' }).contains(remove)).toBe(false);
    fireEvent.click(remove);
    expect(pressed).toBe(1);
  });
});
