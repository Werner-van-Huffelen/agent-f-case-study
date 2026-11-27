import { forwardRef } from 'react';
import { Amount, Badge, Button } from '../../components';
import type { BadgeColor } from '../../components';
import type { GuideAmount, GuideLineageTarget, GuideOption, GuideTurn } from '../../domain/guide';
import type { Translator } from '../../profile';
import { say, sayLabel, sayLine } from './say';

const TAG_COLORS: Record<string, BadgeColor> = {
  'urgency.label.doNow': 'error',
  'urgency.label.next': 'warning',
  'urgency.label.canWait': 'gray',
};

const HIERARCHY = { primary: 'primary', secondary: 'secondary', link: 'link-gray' } as const;

interface TurnViewProps {
  turn: GuideTurn;
  t: Translator['t'];
  locale: string;
  /** An earlier message: its options are gone, except those that are still useful (see `options`). */
  past?: boolean;
  /** The options to show; defaults to all of the turn's. */
  options?: GuideOption[];
  onOption: (option: GuideOption) => void;
  onOpenLineage: (target: GuideLineageTarget) => void;
}

/** One message of the guide: tags, the sentences, the figures as `Amount`s and the options as buttons. */
export const TurnView = forwardRef<HTMLElement, TurnViewProps>(function TurnView(
  { turn, t, locale, past = false, options = turn.options, onOption, onOpenLineage },
  ref,
) {
  return (
    <article ref={ref} tabIndex={-1} className={['ds-guide__turn', past ? 'ds-guide__turn--past' : ''].filter(Boolean).join(' ')}>
      {turn.tags.length > 0 && (
        <ul className="ds-guide__tags">
          {turn.tags.map((tag) => (
            <li key={tag.key}>
              <Badge size="sm" color={TAG_COLORS[tag.key] ?? 'gray'}>
                {say(t, tag)}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <p className="ds-guide__lead">{say(t, turn.lead)}</p>
      {turn.lines.map((line, index) => (
        <p key={index} className={['ds-guide__line', 'raw' in line ? 'ds-guide__line--quote' : ''].filter(Boolean).join(' ')}>
          {sayLine(t, line)}
        </p>
      ))}
      {turn.amounts.length > 0 && (
        <dl className="ds-guide__amounts">
          {turn.amounts.map((amount) => (
            <div key={amount.id} className="ds-guide__amount">
              <dt className="ds-guide__amount-label">{say(t, amount.label)}</dt>
              <dd className="ds-guide__amount-value">
                <GuideAmountView amount={amount} t={t} locale={locale} onOpen={onOpenLineage} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {options.length > 0 && (
        <div className="ds-guide__options">
          {options.map((option) => (
            <Button key={option.id} size="sm" hierarchy={HIERARCHY[option.emphasis]} onClick={() => onOption(option)}>
              {sayLabel(t, option.label)}
              {option.suggested && <span className="ds-guide__suggested">{t('guide.option.suggested')}</span>}
            </Button>
          ))}
        </div>
      )}
    </article>
  );
});

/** A figure of a message: always an `Amount`; it opens its lineage where there is one, and says why when it is unknown or provisional. */
function GuideAmountView({ amount, t, locale, onOpen }: { amount: GuideAmount; t: Translator['t']; locale: string; onOpen: (target: GuideLineageTarget) => void }) {
  const reason = amount.stateKey ? t(amount.stateKey) : null;
  if (amount.cents === null || amount.state === 'unknown') {
    const stateLabel = reason ?? t('guide.amount.unknown');
    return (
      <span className="ds-guide__amount-figure">
        <Amount cents={null} state="unknown" stateLabel={stateLabel} currency={amount.currency} locale={locale} align="start" />
        <span className="ds-guide__amount-note">{stateLabel}</span>
      </span>
    );
  }
  const target = amount.target;
  return (
    <span className="ds-guide__amount-figure">
      <Amount
        cents={amount.cents}
        currency={amount.currency}
        locale={locale}
        align="start"
        state={amount.state}
        stateLabel={reason ?? undefined}
        label={say(t, amount.label)}
        onOpen={target ? () => onOpen(target) : undefined}
      />
      {amount.state === 'provisional' && reason && <span className="ds-guide__amount-note">{reason}</span>}
    </span>
  );
}
