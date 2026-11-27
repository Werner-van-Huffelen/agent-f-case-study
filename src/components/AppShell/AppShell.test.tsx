// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AppShell } from './AppShell';

afterEach(cleanup);

const base = {
  sidebar: <a href="#x">Home</a>,
  sidebarLabel: 'Main',
  headerLabel: 'Page bar',
  skipLabel: 'Skip to the content',
};

describe('AppShell', () => {
  it('has the four landmarks and the content inside main', () => {
    render(<AppShell {...base} panel={<p>Guide</p>} panelLabel="Guide panel"><p>Content</p></AppShell>);
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(screen.getByRole('main').textContent).toContain('Content');
    expect(screen.getByRole('complementary', { name: 'Guide panel' }).textContent).toContain('Guide');
  });

  it('has no aside without a panel', () => {
    render(<AppShell {...base}><p>Content</p></AppShell>);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('puts a skip link first that points at main', () => {
    render(<AppShell {...base}><p>Content</p></AppShell>);
    const skip = screen.getByRole('link', { name: 'Skip to the content' });
    expect(skip.getAttribute('href')).toBe(`#${screen.getByRole('main').id}`);
    expect(document.querySelector('.ds-shell')!.firstElementChild).toBe(skip);
  });

  it('opens the search from the hint, with the shortcut shown', () => {
    const onOpen = vi.fn();
    render(<AppShell {...base} search={{ label: 'Search', shortcut: '⌘K', onOpen }}><p>c</p></AppShell>);
    expect(screen.getByText('⌘K')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Search/ }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('renders breadcrumb, actions and avatar slots in the top bar', () => {
    render(
      <AppShell {...base} breadcrumb={<span>Crumb</span>} actions={<button>Act</button>} avatar={<span>AV</span>}>
        <p>c</p>
      </AppShell>,
    );
    const header = screen.getByRole('banner');
    expect(header.textContent).toContain('Crumb');
    expect(header.textContent).toContain('Act');
    expect(header.textContent).toContain('AV');
  });
});

describe('AppShell sidebar landmark', () => {
  it('can leave the landmark to sidebar content that brings its own', () => {
    render(<AppShell {...base} sidebarLandmark={false} sidebar={<nav aria-label="Inner">x</nav>}>content</AppShell>);
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
  });
});

describe('AppShell panel placement', () => {
  it.each(['side', 'bottom', 'floating'] as const)('places the panel: %s', (placement) => {
    const { container } = render(
      <AppShell {...base} panelPlacement={placement} panel={<p>panel</p>} panelLabel="Panel">content</AppShell>,
    );
    expect(container.querySelector(`.ds-shell__panel--${placement}`)).toBeTruthy();
    expect(screen.getByRole('complementary', { name: 'Panel' })).toBeTruthy();
  });
});

describe('AppShell collapsed sidebar', () => {
  it('narrows the sidebar column to a rail when collapsed', () => {
    const { container, rerender } = render(<AppShell {...base}>content</AppShell>);
    expect(container.querySelector('.ds-shell__sidebar--collapsed')).toBeNull();
    rerender(<AppShell {...base} sidebarCollapsed>content</AppShell>);
    expect(container.querySelector('.ds-shell__sidebar--collapsed')).toBeTruthy();
  });
});
