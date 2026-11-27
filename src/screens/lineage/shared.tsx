import type { ReactNode } from 'react';
import { Amount, MaskedValue } from '../../components';
import { maskDetail } from '../../domain';
import type { CentsAmount, MaskKind } from '../../domain';
import { useProfile } from '../../profile';
import { useNavigator, usePermissions } from '../../app';
import type { LineageTarget } from '../../app';

/** One label and its value, the way the panel lists details. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ds-lineage__row">
      <dt className="ds-lineage__label">{label}</dt>
      <dd className="ds-lineage__value">{children}</dd>
    </div>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <dl className="ds-lineage__rows">{children}</dl>;
}

export function Section({ title, intro, children }: { title?: string; intro?: string; children: ReactNode }) {
  return (
    <section className="ds-lineage__section">
      {title && <h3 className="ds-lineage__heading">{title}</h3>}
      {intro && <p className="ds-lineage__note">{intro}</p>}
      {children}
    </section>
  );
}

/** Every amount in the panel: an `Amount` that opens its own lineage when it has one to open. */
export function Money({ value, label, open, onOpen }: { value: CentsAmount; label?: string; open?: LineageTarget; onOpen?: () => void }) {
  const { locale } = useProfile();
  const { openPanel } = useNavigator();
  return (
    <Amount
      cents={value.cents}
      currency={value.currency}
      locale={locale}
      label={open || onOpen ? label : undefined}
      onOpen={onOpen ?? (open ? () => openPanel({ type: 'lineage', target: open }) : undefined)}
    />
  );
}

/** What the current role may see in the panel. */
export function useSeeing() {
  const permissions = usePermissions();
  return {
    bank: permissions.canSeeBankDetails,
    contact: permissions.canSeeContactDetails,
    // The tax advisor reads the books in accounting terms: account numbers, debit and credit.
    accounting: permissions.view === 'books',
  };
}

export interface ViewContext {
  t: (key: string, params?: Record<string, string | number>) => string;
  books: import('../../domain').Books;
  locale: string;
  /** The customer's language for words (country names), apart from the number and date format `locale`. */
  wordsLocale: string;
  chart: string;
  see: ReturnType<typeof useSeeing>;
  open: (target: LineageTarget) => void;
  /** Whether the profile has words for a key (some details exist only for some customers). */
  has: (key: string) => boolean;
}

/** What a target needs the panel to show: a title, the path, the tabs and what is in each. */
export interface LineageView {
  title: string;
  crumbs: import('../../components').BreadcrumbItem[];
  tabs: { key: string; label: string }[];
  render: (tab: string, setTab: (tab: string) => void) => ReactNode;
}

export function formatDate(iso: string | null, locale: string, withTime = false): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' } : {}), timeZone: 'UTC' }).format(date);
  } catch {
    return iso;
  }
}

/** Where a row came from, as one line: the load, what kind it was and when it finished. */
export function describeLoad(
  t: ViewContext['t'],
  locale: string,
  source: { load: string; loadKind: string | null; loadFinishedAt: string | null },
): string {
  if (!source.loadKind) return t('lineage.invoice.load.unlisted', { load: source.load });
  return t('lineage.invoice.load.value', {
    load: source.load,
    kind: t(`lineage.invoice.load.${source.loadKind}`),
    date: formatDate(source.loadFinishedAt, locale, true) ?? t('lineage.unknown'),
  });
}

/** A bank or contact detail, hidden until the person asks (F12). */
export function Masked({ t, kind, value, name }: { t: (key: string) => string; kind: MaskKind; value: string; name: string }) {
  return <MaskedValue value={value} masked={maskDetail(kind, value)} showLabel={t('lineage.mask.show')} hideLabel={t('lineage.mask.hide')} name={name} />;
}
