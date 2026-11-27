// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TableFooter } from './TableFooter';

afterEach(cleanup);

const props = {
  total: 214,
  page: 1,
  pageSize: 10,
  pageSizeOptions: [10, 25, 50],
  pageSizeLabel: (size: number) => `${size} records`,
  pageSizeAriaLabel: 'Records per page',
  rangeLabel: '1–10 of 214',
  ariaLabel: 'Pages',
  previousLabel: 'Previous page',
  nextLabel: 'Next page',
  pageLabel: (page: number) => `Page ${page}`,
};

describe('TableFooter', () => {
  it('shows the page size, the pages and the range', () => {
    render(<TableFooter {...props} onPageChange={() => {}} onPageSizeChange={() => {}} />);
    expect((screen.getByRole('combobox', { name: 'Records per page' }) as HTMLSelectElement).value).toBe('10');
    expect(screen.getByRole('button', { name: 'Page 1' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('1–10 of 214')).toBeTruthy();
  });

  it('changes the page and the page size', () => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();
    render(<TableFooter {...props} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '25' } });
    expect(onPageSizeChange).toHaveBeenCalledWith(25);
  });

  it('disables previous on the first page and next on the last', () => {
    const { rerender } = render(<TableFooter {...props} onPageChange={() => {}} onPageSizeChange={() => {}} />);
    expect((screen.getByRole('button', { name: 'Previous page' }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<TableFooter {...props} page={22} onPageChange={() => {}} onPageSizeChange={() => {}} />);
    expect((screen.getByRole('button', { name: 'Next page' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
