import { Amount } from '../../components';
import { useApp } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import type { LineageTarget } from '../../app/Navigation';
import { useProfile, useT } from '../../profile';

interface FigureProps {
  cents: number;
  currency: string;
  /** What the amount opens, as the Amount's accessible name ("Invoice RE-1"). */
  label?: string;
  /** Where its lineage is; without one the amount is only shown. */
  target?: LineageTarget;
  /** The questions the figure depends on: provisional while any of them is open. */
  dependsOn?: readonly string[];
  /** Provisional whatever the questions say (a figure that is only true if the answer is confirmed). */
  provisionalLabel?: string;
  align?: 'start' | 'end';
}

/** An amount of the screen: formatted by the customer's locale, provisional while a question it depends on is open, and opening its lineage. */
export function Figure({ cents, currency, label, target, dependsOn, provisionalLabel, align = 'start' }: FigureProps) {
  const t = useT();
  const { locale } = useProfile();
  const { state } = useApp();
  const { openPanel } = useNavigator();
  const open = dependsOn?.some((id) => !(id in state.decisions)) ?? false;
  const stateLabel = provisionalLabel ?? (open ? t('decisions.amount.provisional') : undefined);
  return (
    <Amount
      cents={cents}
      currency={currency}
      locale={locale}
      align={align}
      state={stateLabel ? 'provisional' : 'final'}
      stateLabel={stateLabel}
      label={label}
      onOpen={target ? () => openPanel({ type: 'lineage', target }) : undefined}
    />
  );
}

/** An amount the data doesn't have: shown as unknown, with the reason in words. */
export function UnknownFigure({ currency, locale, reason }: { currency: string; locale: string; reason: string }) {
  return <Amount cents={null} currency={currency} locale={locale} align="start" state="unknown" stateLabel={reason} />;
}
