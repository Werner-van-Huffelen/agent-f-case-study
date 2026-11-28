import React, { useCallback, useRef } from 'react';
import type { TableProps, TableSortDirection } from './Table.types';
import { Icon } from '../Icons';

const Table: React.FC<TableProps> = ({
  columns,
  rows,
  size = 'md',
  dividers = 'divider-line',
  selectable = false,
  leadActionType = 'checkbox',
  selectedRows = [],
  onSelectionChange,
  onSort,
  onRowClick,
  className = '',
}) => {
  const lastClickedIndex = useRef<number | null>(null);

  const allSelected = rows.length > 0 && rows.every((r) => selectedRows.includes(r.key));
  const someSelected = selectedRows.length > 0 && !allSelected;

  const handleSelectAll = useCallback(() => {
    if (allSelected) {
      onSelectionChange?.([]);
    } else {
      onSelectionChange?.(rows.map((r) => r.key));
    }
  }, [allSelected, rows, onSelectionChange]);

  const handleSelectRow = useCallback(
    (key: string, rowIndex: number, shiftKey: boolean) => {
      if (leadActionType === 'radio') {
        onSelectionChange?.([key]);
        lastClickedIndex.current = rowIndex;
        return;
      }

      if (shiftKey && lastClickedIndex.current !== null) {
        const start = Math.min(lastClickedIndex.current, rowIndex);
        const end = Math.max(lastClickedIndex.current, rowIndex);
        const rangeKeys = rows.slice(start, end + 1).map((r) => r.key);
        const merged = new Set([...selectedRows, ...rangeKeys]);
        onSelectionChange?.(Array.from(merged));
      } else if (selectedRows.includes(key)) {
        onSelectionChange?.(selectedRows.filter((k) => k !== key));
      } else {
        onSelectionChange?.([...selectedRows, key]);
      }

      lastClickedIndex.current = rowIndex;
    },
    [selectedRows, onSelectionChange, leadActionType, rows]
  );

  const handleSort = useCallback(
    (colKey: string, current: TableSortDirection) => {
      const next: TableSortDirection = current === 'asc' ? 'desc' : current === 'desc' ? 'none' : 'asc';
      onSort?.(colKey, next);
    },
    [onSort]
  );

  return (
    <div
      className={[
        'ds-table-wrapper',
        `ds-table-wrapper--${dividers}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <table className={`ds-table ds-table--${size}`}>
        <thead>
          <tr className="ds-table__header-row">
            {selectable && (
              <th className="ds-table__header-cell ds-table__header-cell--checkbox">
                {leadActionType === 'checkbox' && (
                  <span
                    className={[
                      'ds-table__checkbox',
                      allSelected ? 'ds-table__checkbox--checked' : '',
                      someSelected ? 'ds-table__checkbox--indeterminate' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    role="checkbox"
                    aria-checked={allSelected ? true : someSelected ? 'mixed' : false}
                    tabIndex={0}
                    onClick={handleSelectAll}
                    onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); handleSelectAll(); } }}
                  >
                    {allSelected && (
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M8.33 2.5L3.75 7.08 1.67 5" />
                      </svg>
                    )}
                    {someSelected && !allSelected && (
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                        <path d="M2 5h6" />
                      </svg>
                    )}
                  </span>
                )}
              </th>
            )}
            {columns.map((col) => (
              <th
                key={col.key}
                className="ds-table__header-cell"
                style={{ width: col.width, textAlign: col.align }}
              >
                <div
                  className={[
                    'ds-table__header-label',
                    col.sortable ? 'ds-table__header-label--sortable' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => col.sortable && handleSort(col.key, col.sortDirection || 'none')}
                >
                  <span>{col.label}</span>
                  {col.sortable && (
                    <span className="ds-table__sort-icon">
                      {col.sortDirection === 'asc' && (
                        <Icon name="chevron-up" size={12} />
                      )}
                      {col.sortDirection === 'desc' && (
                        <Icon name="chevron-down" size={12} />
                      )}
                      {(!col.sortDirection || col.sortDirection === 'none' || col.sortDirection === 'selector') && (
                        <Icon name="chevron-selector-vertical" size={12} />
                      )}
                    </span>
                  )}
                  {col.helpIcon && (
                    <span className="ds-table__help-icon">
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="8" cy="8" r="6" />
                        <path d="M6.06 6a2 2 0 013.89.67c0 1.33-2 2-2 2M8 11h.01" />
                      </svg>
                    </span>
                  )}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIdx) => {
            const isSelected = selectedRows.includes(row.key);
            return (
              <tr
                key={row.key}
                className={[
                  'ds-table__row',
                  isSelected ? 'ds-table__row--selected' : '',
                  dividers === 'alternating-fills' && rowIdx % 2 === 1
                    ? 'ds-table__row--alt'
                    : '',
                  onRowClick ? 'ds-table__row--clickable' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={
                  onRowClick
                    ? (e) => {
                        // The row's own buttons, links and fields keep their own click.
                        if ((e.target as HTMLElement).closest('button, a, input, select, textarea, label, [role="checkbox"]')) return;
                        onRowClick(row);
                      }
                    : undefined
                }
              >
                {selectable && (
                  <td className="ds-table__cell ds-table__cell--action">
                    {leadActionType === 'checkbox' && (
                      <span
                        className={`ds-table__checkbox ${isSelected ? 'ds-table__checkbox--checked' : ''}`}
                        role="checkbox"
                        aria-checked={isSelected}
                        tabIndex={0}
                        onClick={(e) => handleSelectRow(row.key, rowIdx, e.shiftKey)}
                        onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); handleSelectRow(row.key, rowIdx, e.shiftKey); } }}
                      >
                        {isSelected && (
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M8.33 2.5L3.75 7.08 1.67 5" />
                          </svg>
                        )}
                      </span>
                    )}
                    {leadActionType === 'radio' && (
                      <span
                        className={`ds-table__radio ${isSelected ? 'ds-table__radio--checked' : ''}`}
                        role="radio"
                        aria-checked={isSelected}
                        tabIndex={0}
                        onClick={(e) => handleSelectRow(row.key, rowIdx, e.shiftKey)}
                        onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); handleSelectRow(row.key, rowIdx, e.shiftKey); } }}
                      >
                        {isSelected && <span className="ds-table__radio-dot" />}
                      </span>
                    )}
                  </td>
                )}
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className="ds-table__cell"
                    style={{ textAlign: col.align }}
                  >
                    {col.render ? col.render(row[col.key], row) : (
                      <span className="ds-table__cell-text">{String(row[col.key] ?? '')}</span>
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

Table.displayName = 'Table';
export { Table };
export default Table;
