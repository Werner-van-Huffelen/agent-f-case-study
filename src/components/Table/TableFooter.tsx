import { Icon } from '../Icons';
import { getPageNumbers } from './Pagination';

export interface TableFooterProps {
  /** Number of records in the whole table. */
  total: number;
  /** The page shown, from 1. */
  page: number;
  pageSize: number;
  /** The page sizes to choose from, e.g. [10, 25, 50]. */
  pageSizeOptions: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  /** Text of one page size option, e.g. "10 records". */
  pageSizeLabel: (size: number) => string;
  /** Accessible name of the page size select. */
  pageSizeAriaLabel: string;
  /** The range shown, on the right, e.g. "1–10 of 214". */
  rangeLabel: string;
  /** Accessible names of the page controls. */
  ariaLabel: string;
  previousLabel: string;
  nextLabel: string;
  /** Accessible name of one page button, e.g. "Page 2". */
  pageLabel: (page: number) => string;
  className?: string;
}

/** The foot of a table: the page size on the left, the pages in the middle and the range on the right. Fills the table's width. */
const TableFooter = ({
  total,
  page,
  pageSize,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
  pageSizeLabel,
  pageSizeAriaLabel,
  rangeLabel,
  ariaLabel,
  previousLabel,
  nextLabel,
  pageLabel,
  className = '',
}: TableFooterProps) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className={['ds-table-footer', className].filter(Boolean).join(' ')}>
      <select className="ds-table-footer__size" aria-label={pageSizeAriaLabel} value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))}>
        {pageSizeOptions.map((size) => (
          <option key={size} value={size}>
            {pageSizeLabel(size)}
          </option>
        ))}
      </select>
      <nav className="ds-table-footer__pages" aria-label={ariaLabel}>
        <button type="button" className="ds-pagination__number" aria-label={previousLabel} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          <Icon name="chevron-left" size={16} />
        </button>
        {getPageNumbers(page, pages).map((entry, index) =>
          entry === '...' ? (
            <span key={`gap-${index}`} className="ds-pagination__number ds-pagination__number--ellipsis" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              className={['ds-pagination__number', entry === page ? 'ds-pagination__number--active' : ''].filter(Boolean).join(' ')}
              aria-label={pageLabel(entry)}
              aria-current={entry === page ? 'page' : undefined}
              onClick={() => onPageChange(entry)}
            >
              {entry}
            </button>
          ),
        )}
        <button type="button" className="ds-pagination__number" aria-label={nextLabel} disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
          <Icon name="chevron-right" size={16} />
        </button>
      </nav>
      <span className="ds-table-footer__range">{rangeLabel}</span>
    </div>
  );
};

TableFooter.displayName = 'TableFooter';

export { TableFooter };
