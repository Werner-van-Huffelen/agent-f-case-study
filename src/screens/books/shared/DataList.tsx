import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Button, ButtonGroup, EmptyState, Icon, InputField, Skeleton, Table, TableFooter, Tabs } from '../../../components';
import { usePageChrome } from '../../../app/ScreenHeader';
import type { TabItem, TableColumn, TableRow } from '../../../components';
import { useProfile, useT } from '../../../profile';
import { FilterChips } from './Chips';
import type { Chip } from './Chips';
import './list.css';

export interface ListColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right';
  cell: (item: T) => ReactNode;
}

export interface Segments {
  /** Names the group for screen readers. */
  label: string;
  items: { key: string; label: string }[];
  value: string;
  onChange: (key: string) => void;
}

export interface DataListProps<T> {
  /** `loading` shows a skeleton, `error` the failed load with a retry; the screens show `ready` once the books are in. */
  status?: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  columns: ListColumn<T>[];
  /** The rows after the filters. */
  items: T[];
  rowKey: (item: T) => string;
  /** A click on a row (outside its controls) opens the item, e.g. its lineage (decision 240). */
  onRowClick?: (item: T) => void;
  /** Tabs above the table, for the kind of record. */
  tabs?: { label: string; items: TabItem[]; value: string; onChange: (key: string) => void };
  segments?: Segments;
  /** Left out for a list with nothing to search by. */
  search?: { label: string; value: string; onChange: (value: string) => void };
  /** Filters without a control of their own, removable. */
  chips?: Chip[];
  /** Any filter is on: an empty result then says "nothing matches" and offers to clear them. */
  filtered: boolean;
  onClear: () => void;
  /** Changes whenever the filters do, so the list goes back to its first page. */
  resetKey: string;
  /** The text of the count, for example "1,280 invoices". */
  count: string;
  /** What is added up under the table: amounts that open their lineage. */
  sums: ReactNode;
  /** Said under the sums, in muted text. */
  note?: ReactNode;
  /** What is shown when the books hold no rows at all. */
  empty: { title: string; description: string };
  /** Alerts above the table: a failed load, a warning. */
  notice?: ReactNode;
  /** Something about the rows shown, between the filters and the table (decision 242). */
  beforeTable?: ReactNode;
  pageSizes?: number[];
}

const DEFAULT_SIZES = [25, 50, 100];

/**
 * The shared shape of a list in the books: tabs and filters on top, the table in the middle, then the
 * count and the totals and the pages. Only the page on view is rendered, so 1,280 invoices stay fast.
 */
export function DataList<T>({ status = 'ready', onRetry, columns, items, rowKey, onRowClick, tabs, segments, search, chips = [], filtered, onClear, resetKey, count, sums, note, empty, notice, beforeTable, pageSizes = DEFAULT_SIZES }: DataListProps<T>) {
  const t = useT();
  const { locale } = useProfile();
  const nf = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const [pageSize, setPageSize] = useState(pageSizes[0]);
  const [at, setAt] = useState({ key: resetKey, page: 1 });

  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(at.key === resetKey ? at.page : 1, pages);
  const from = (page - 1) * pageSize;
  const shown = items.slice(from, from + pageSize);

  const tableColumns = useMemo<TableColumn[]>(
    () =>
      columns.map((column) => ({
        key: column.key,
        label: column.label,
        align: column.align,
        render: (_value, row) => column.cell((row as TableRow & { item: T }).item),
      })),
    [columns],
  );
  const chrome = usePageChrome();
  const rows = useMemo<TableRow[]>(() => shown.map((item) => ({ key: rowKey(item), item })), [shown, rowKey]);

  if (status === 'loading') {
    return (
      <section className="ds-list ds-list__skeleton" aria-busy="true">
        <Skeleton variant="block" size="sm" label={t('books.list.loading')} />
        <Skeleton lines={6} />
      </section>
    );
  }
  if (status === 'error') {
    return (
      <section className="ds-list">
        <Alert
          variant="error"
          title={t('books.list.error.title')}
          action={
            onRetry && (
              <Button hierarchy="secondary" size="sm" onClick={onRetry}>
                {t('books.list.error.retry')}
              </Button>
            )
          }
        >
          {t('books.list.error.description')}
        </Alert>
      </section>
    );
  }

  const none = items.length === 0;
  return (
    <section className="ds-list">
      {notice}
      {tabs && <Tabs items={tabs.items} value={tabs.value} onChange={tabs.onChange} ariaLabel={tabs.label} />}
      <div className="ds-list__toolbar">
        {segments ? (
          <div className="ds-list__segments" role="group" aria-label={segments.label}>
            <ButtonGroup variant="tabs" items={segments.items} value={segments.value} onChange={segments.onChange} />
          </div>
        ) : (
          <span />
        )}
        <div className="ds-list__filters">
          {/* Inside the shell, Search and filter takes the list's search place, one search per screen (decision 245). */}
          {chrome ? (
            <button type="button" className="ds-page-header__search ds-list__search-and-filter" onClick={chrome.search.onOpen}>
              <Icon name="search-lg" size={16} />
              <span className="ds-page-header__search-label">{t('books.list.searchAndFilter')}</span>
              {chrome.search.shortcut && <kbd className="ds-page-header__search-shortcut">{chrome.search.shortcut}</kbd>}
            </button>
          ) : search && (
            <InputField
              className="ds-list__search"
              size="sm"
              aria-label={search.label}
              placeholder={search.label}
              htmlType="search"
              value={search.value}
              onChange={(event) => search.onChange(event.target.value)}
            />
          )}
        </div>
      </div>
      {/* The filter tags with Clear filters right beside them (decision 247). */}
      {(chips.length > 0 || filtered) && (
        <div className="ds-list__chip-row">
          <FilterChips chips={chips} />
          {filtered && (
            <Button hierarchy="link-gray" size="sm" onClick={onClear}>
              {t('books.list.clear')}
            </Button>
          )}
        </div>
      )}
      {beforeTable}

      {none ? (
        <EmptyState
          title={filtered ? t('books.list.nomatch.title') : empty.title}
          description={filtered ? t('books.list.nomatch.description') : empty.description}
          action={
            filtered ? (
              <Button hierarchy="secondary" onClick={onClear}>
                {t('books.list.clear')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="ds-list__table">
          <Table columns={tableColumns} rows={rows} size="md" onRowClick={onRowClick ? (row) => onRowClick((row as TableRow & { item: T }).item) : undefined} />
        </div>
      )}

      <div className="ds-list__totals" role="status">
        <span className="ds-list__count">{count}</span>
        <span className="ds-list__sums">{sums}</span>
      </div>
      {note && <p className="ds-list__note">{note}</p>}

      {!none && (
        <TableFooter
          total={items.length}
          page={page}
          pageSize={pageSize}
          pageSizeOptions={pageSizes}
          onPageChange={(next) => setAt({ key: resetKey, page: next })}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setAt({ key: resetKey, page: 1 });
          }}
          pageSizeLabel={(size) => t('books.list.pagesize', { count: size })}
          pageSizeAriaLabel={t('books.list.pagesize.label')}
          rangeLabel={t('books.list.range', { from: nf.format(from + 1), to: nf.format(from + shown.length), total: nf.format(items.length) })}
          ariaLabel={t('books.list.pages')}
          previousLabel={t('books.list.previous')}
          nextLabel={t('books.list.next')}
          pageLabel={(n) => t('books.list.page', { page: n })}
        />
      )}
    </section>
  );
}
