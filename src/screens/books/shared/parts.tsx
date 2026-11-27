import { useCallback, useMemo } from 'react';
import { Amount, MaskedValue } from '../../../components';
import { linkedInvoices, maskDetail, partnerOf, referencedTransactions } from '../../../domain';
import type { MaskKind } from '../../../domain';
import { stepsFor, useApp, useAppData, useNavigator, usePermissions } from '../../../app';
import type { LineageTarget } from '../../../app';
import { useProfile, useT } from '../../../profile';

/** Opens a lineage panel. Opening the open receivables is the "where did this come from" step (4) of the onboarding. */
export function useOpenLineage(): (target: LineageTarget) => void {
  const { openPanel } = useNavigator();
  const { actions } = useApp();
  const permissions = usePermissions();
  return useCallback(
    (target) => {
      if (target.kind === 'total' && target.id === 'openReceivables' && stepsFor(permissions.view).includes(4)) actions.completeStep(4);
      openPanel({ type: 'lineage', target });
    },
    [openPanel, actions, permissions.view],
  );
}

export interface MoneyProps {
  cents: number;
  currency: string;
  /** What opens, in words: "Gross amount of {id}". Only used when there is a target. */
  label?: string;
  /** What the amount opens; without one the amount is plain (a sum of a filtered list has no source of its own). */
  target?: LineageTarget;
  provisional?: boolean;
  align?: 'start' | 'end';
}

/** Every amount of the lists: an `Amount` in the profile's locale that opens its lineage, marked provisional where a question is open. */
export function Money({ cents, currency, label, target, provisional = false, align }: MoneyProps) {
  const t = useT();
  const { locale } = useProfile();
  const open = useOpenLineage();
  return (
    <Amount
      cents={cents}
      currency={currency}
      locale={locale}
      align={align}
      state={provisional ? 'provisional' : 'final'}
      stateLabel={provisional ? t('books.provisional') : undefined}
      label={target ? label : undefined}
      onOpen={target ? () => open(target) : undefined}
    />
  );
}

/** A bank or contact detail, hidden until the person asks (F12). The real value is only in the page once it is shown. */
export function Masked({ kind, value, name }: { kind: MaskKind; value: string; name: string }) {
  const t = useT();
  if (value === '') return <span className="ds-list__unknown">{t('books.unknown')}</span>;
  return <MaskedValue value={value} masked={maskDetail(kind, value)} showLabel={t('books.mask.show')} hideLabel={t('books.mask.hide')} name={name} />;
}

export interface OpenQuestions {
  /** Invoices behind a question that is still open. */
  invoiceIds: ReadonlySet<string>;
  /** Invoices behind a tax question that is still open, including all invoices of a partner such a question is about. */
  taxInvoiceIds: ReadonlySet<string>;
  /** Bank transactions behind a question that is still open. */
  transactionIds: ReadonlySet<string>;
  /** The first group with an open question about a partner. */
  groupOfPartner: ReadonlyMap<string, string>;
  /** The first group of open tax questions. */
  firstTaxGroupId: string | null;
}

/** What the questions still open touch, after the answers given in this walkthrough. */
export function useOpenQuestions(): OpenQuestions {
  const { books, groups } = useAppData();
  const { state } = useApp();
  return useMemo(() => {
    const invoiceIds = new Set<string>();
    const taxInvoiceIds = new Set<string>();
    const transactionIds = new Set<string>();
    const groupOfPartner = new Map<string, string>();
    let firstTaxGroupId: string | null = null;
    for (const group of groups) {
      for (const id of group.decisionIds) {
        if (id in state.decisions) continue;
        const decision = books.decisionById.get(id);
        if (!decision) continue;
        if (group.tier === 'tax' && firstTaxGroupId === null) firstTaxGroupId = group.id;
        for (const invoice of linkedInvoices(books, decision)) {
          invoiceIds.add(invoice.id);
          if (group.tier === 'tax') taxInvoiceIds.add(invoice.id);
        }
        for (const transaction of referencedTransactions(books, decision)) transactionIds.add(transaction.id);
        const partner = partnerOf(books, decision);
        if (partner !== undefined && !groupOfPartner.has(partner)) groupOfPartner.set(partner, group.id);
        // A tax question about a partner (its VAT id, its country) puts the VAT on all of that partner's invoices in doubt.
        if (partner !== undefined && group.tier === 'tax') for (const invoice of books.invoicesByPartner.get(partner) ?? []) taxInvoiceIds.add(invoice.id);
      }
    }
    return { invoiceIds, taxInvoiceIds, transactionIds, groupOfPartner, firstTaxGroupId };
  }, [books, groups, state.decisions]);
}

/** Case-insensitive "contains", for the text filters. */
export function contains(text: string, query: string): boolean {
  return text.toLowerCase().includes(query.trim().toLowerCase());
}

/** A date from the data as the locale writes it. The data has no time, so UTC keeps the day. */
export function useDate(): (iso: string) => string {
  const { locale } = useProfile();
  return useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
    return (iso: string) => {
      const date = new Date(iso);
      return Number.isNaN(date.getTime()) ? iso : format.format(date);
    };
  }, [locale]);
}

/** A count as the locale writes it: 1,280. */
export function useCount(): (value: number) => string {
  const { locale } = useProfile();
  return useMemo(() => {
    const format = new Intl.NumberFormat(locale);
    return (value: number) => format.format(value);
  }, [locale]);
}
