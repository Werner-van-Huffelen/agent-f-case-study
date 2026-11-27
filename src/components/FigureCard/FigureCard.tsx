import { formatMoney } from '../../data/money';
import { Amount } from '../Amount';
import { Badge } from '../Badge';
import { Icon } from '../Icons';
import type { FigureCardProps } from './FigureCard.types';

/** A large figure with its label. With onOpen the whole card is one button that opens the lineage. */
const FigureCard = ({
  label,
  icon,
  change,
  context,
  onOpen,
  state = 'final',
  stateLabel,
  cents,
  currency,
  locale,
  count,
  status,
  tone,
  className = '',
}: FigureCardProps) => {
  const isMoney = count === undefined;
  const isUnknown = isMoney && (cents === null || cents === undefined || state === 'unknown');
  const isProvisional = !isUnknown && state === 'provisional';

  // Spoken value, built here because the card is the button; the Amount inside is then display only.
  const display = isMoney
    ? isUnknown
      ? (stateLabel ?? '')
      : formatForName(cents as number, currency ?? '', locale ?? '')
    : String(count);
  const signal = status ?? (isProvisional && stateLabel ? { label: stateLabel, color: 'warning' as const, icon: <Icon name="alert-triangle" size={12} /> } : undefined);
  const name = [label, display, change?.label, isProvisional ? stateLabel : null, status?.label, context].filter(Boolean).join(', ');

  const figure = isMoney ? (
    <Amount
      cents={isUnknown ? null : (cents as number)}
      currency={currency ?? ''}
      locale={locale ?? 'en'}
      state={state}
      stateLabel={stateLabel as string}
      align="start"
      className="ds-figure__amount"
    />
  ) : (
    <span className="ds-figure__count">{count}</span>
  );

  const body = (
    <>
      {icon && <span className="ds-figure__icon" aria-hidden="true">{icon}</span>}
      <span className="ds-figure__row">
        <span className="ds-figure__value">{figure}</span>
        {change && <span className={`ds-figure__change ds-figure__change--${change.tone ?? 'neutral'}`}>{change.label}</span>}
      </span>
      <span className="ds-figure__label">{label}</span>
      {context && <span className="ds-figure__context">{context}</span>}
      {signal && (
        <span className="ds-figure__status">
          <Badge size="sm" color={signal.color} icon={signal.icon ? 'icon-leading' : 'none'} iconElement={signal.icon}>
            {signal.label}
          </Badge>
        </span>
      )}
    </>
  );

  const classes = [
    'ds-figure',
    isProvisional ? 'ds-figure--provisional' : '',
    tone ? `ds-figure--${tone}` : '',
    onOpen ? 'ds-figure--interactive' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (onOpen) {
    return (
      <button type="button" className={classes} onClick={onOpen} aria-label={name}>
        {body}
      </button>
    );
  }
  return <div className={classes}>{body}</div>;
};

function formatForName(cents: number, currency: string, locale: string): string {
  try {
    return formatMoney(cents, currency, locale || 'en');
  } catch {
    return '';
  }
}

FigureCard.displayName = 'FigureCard';

export { FigureCard };
export default FigureCard;
