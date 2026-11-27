// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AppShell } from './AppShell';

afterEach(cleanup);

const base = {
  sidebar: <a href="#x">Home</a>,
  sidebarLabel: 'Main',
  skipLabel: 'Skip to the content',
};

describe('AppShell', () => {
  it('has the sidebar, main and the panel as landmarks, and no top bar', () => {
    render(<AppShell {...base} panel={<p>Guide</p>} panelLabel="Guide panel"><p>Content</p></AppShell>);
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
    expect(screen.queryByRole('banner')).toBeNull();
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

  it('puts the content in one card on the white token, and the sidebar straight on the canvas', () => {
    const { container } = render(<AppShell {...base}><p>Content</p></AppShell>);
    expect(screen.getByRole('main').className).toContain('ds-shell__main');
    expect(container.querySelector('.ds-shell__sidebar')!.className).not.toContain('card');
  });

  it('keeps each page header inside main, so the page brings its own', () => {
    render(<AppShell {...base}><div><h1>Page</h1></div></AppShell>);
    expect(screen.getByRole('main').querySelector('h1')!.textContent).toBe('Page');
    expect(screen.queryByRole('banner')).toBeNull();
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

describe('AppShell overlay', () => {
  it('floats the overlay over the content card, outside the scrolling main', () => {
    const { container } = render(<AppShell {...base} overlay={<button type="button">Ask</button>}>content</AppShell>);
    const overlay = container.querySelector('.ds-shell__overlay')!;
    expect(overlay.contains(screen.getByRole('button', { name: 'Ask' }))).toBe(true);
    expect(screen.getByRole('main').contains(overlay)).toBe(false);
    expect(overlay.parentElement).toBe(screen.getByRole('main').parentElement);
  });

  it('leaves room under the content for the overlay: for its bar, and more when it is open', () => {
    const { rerender } = render(<AppShell {...base} overlay={<span>bar</span>}>content</AppShell>);
    expect(screen.getByRole('main').className).toContain('ds-shell__main--overlay');
    expect(screen.getByRole('main').className).not.toContain('--overlay-open');
    rerender(<AppShell {...base} overlay={<span>thread</span>} overlayOpen>content</AppShell>);
    expect(screen.getByRole('main').className).toContain('ds-shell__main--overlay-open');
  });

  it('adds nothing without an overlay', () => {
    const { container } = render(<AppShell {...base}>content</AppShell>);
    expect(container.querySelector('.ds-shell__overlay')).toBeNull();
    expect(screen.getByRole('main').className).not.toContain('overlay');
  });
});
