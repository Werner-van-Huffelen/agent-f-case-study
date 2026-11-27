import React from 'react';
import { Icon } from '../Icons';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export function getPageNumbers(current: number, total: number): (number | '...')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const pages: (number | '...')[] = [1, 2, 3];

  if (current > 4) pages.push('...');
  if (current > 3 && current < total - 2) {
    pages.length = 0;
    pages.push(1, '...', current - 1, current, current + 1, '...', total);
    return pages;
  }

  if (total > 3) {
    if (!pages.includes('...')) pages.push('...');
    for (let i = total - 2; i <= total; i++) {
      if (!pages.includes(i)) pages.push(i);
    }
  }

  return pages;
}

const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  className = '',
}) => {
  const pages = getPageNumbers(currentPage, totalPages);
  const isFirst = currentPage === 1;
  const isLast = currentPage === totalPages;

  return (
    <div className={`ds-pagination ${className}`.trim()}>
      <div className="ds-pagination__btn-wrap ds-pagination__btn-wrap--left">
        <button
          type="button"
          className={`ds-pagination__btn ds-pagination__btn--prev ${isFirst ? 'ds-pagination__btn--disabled' : ''}`}
          disabled={isFirst}
          onClick={() => onPageChange(currentPage - 1)}
        >
          <Icon name="arrow-left" size={20} />
          <span className="ds-pagination__btn-text">Previous</span>
        </button>
      </div>

      <div className="ds-pagination__numbers">
        {pages.map((page, i) =>
          page === '...' ? (
            <span key={`ellipsis-${i}`} className="ds-pagination__number ds-pagination__number--ellipsis">
              ...
            </span>
          ) : (
            <button
              key={page}
              type="button"
              className={`ds-pagination__number ${page === currentPage ? 'ds-pagination__number--active' : ''}`}
              onClick={() => onPageChange(page)}
            >
              {page}
            </button>
          )
        )}
      </div>

      <div className="ds-pagination__btn-wrap ds-pagination__btn-wrap--right">
        <button
          type="button"
          className={`ds-pagination__btn ds-pagination__btn--next ${isLast ? 'ds-pagination__btn--disabled' : ''}`}
          disabled={isLast}
          onClick={() => onPageChange(currentPage + 1)}
        >
          <span className="ds-pagination__btn-text">Next</span>
          <Icon name="arrow-right" size={20} />
        </button>
      </div>
    </div>
  );
};

Pagination.displayName = 'Pagination';
export { Pagination };
