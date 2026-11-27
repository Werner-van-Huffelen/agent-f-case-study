// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PageHeader } from './PageHeader';

afterEach(cleanup);

describe('PageHeader', () => {
  it('renders the title as the one h1, with its subtitle under it', () => {
    render(<PageHeader title="To review" subtitle="Eleven groups need you." titleId="t" />);
    const heading = screen.getByRole('heading', { level: 1, name: 'To review' });
    expect(heading.id).toBe('t');
    expect(screen.getByText('Eleven groups need you.')).toBeTruthy();
  });

  it('is not a banner landmark, so the page has no second one', () => {
    render(<PageHeader title="To review" />);
    expect(screen.queryByRole('banner')).toBeNull();
  });

  it('shows no tools when it has none', () => {
    const { container } = render(<PageHeader title="Home" />);
    expect(container.querySelector('.ds-page-header__tools')).toBeNull();
    expect(container.querySelector('.ds-page-header__back')).toBeNull();
  });

  it('shows a back link above the title and calls it', () => {
    const onClick = vi.fn();
    render(<PageHeader title="Group" back={{ label: 'All groups', onClick }} />);
    fireEvent.click(screen.getByRole('button', { name: 'All groups' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('shows search as a field with its shortcut and opens it', () => {
    const onOpen = vi.fn();
    render(<PageHeader title="Home" search={{ label: 'Search', shortcut: '⌘K', onOpen }} />);
    expect(screen.getByText('⌘K')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Search/ }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('shows the guide button as pressed while the guide is open', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<PageHeader title="Home" guide={{ label: 'Ask your guide', pressed: false, onToggle }} />);
    expect(screen.getByRole('button', { name: 'Ask your guide' }).getAttribute('aria-pressed')).toBe('false');
    rerender(<PageHeader title="Home" guide={{ label: 'Close the guide', pressed: true, onToggle }} />);
    const button = screen.getByRole('button', { name: 'Close the guide' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('puts the page actions and the meta in their places', () => {
    render(<PageHeader title="Group" meta={<span>Do now</span>} actions={<button type="button">Start</button>} />);
    expect(screen.getByText('Do now').closest('.ds-page-header__meta')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start' }).closest('.ds-page-header__tools')).toBeTruthy();
  });
});
