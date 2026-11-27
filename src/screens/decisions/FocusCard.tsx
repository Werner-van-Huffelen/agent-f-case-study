import { Amount, Button } from '../../components';
import { useProfile, useT } from '../../profile';
import type { Focus } from './focus';
import { useDecisionText } from './text';

interface Props {
  focus: Focus;
  /** Opens the first of the card's groups. */
  onStart: (groupId: string) => void;
  /** When everything is answered: on to the hand-over. */
  onContinue: () => void;
}

/**
 * What to do now, in one card: the questions that need you first, what depends on them, about how
 * long they take, and the screen's one coral button. With nothing urgent it names the next thing;
 * with nothing open it leads on.
 */
export function FocusCard({ focus, onStart, onContinue }: Props) {
  const t = useT();
  const text = useDecisionText();
  const { locale } = useProfile();
  const { kind, first, questions, tier, atRisk, minutes } = focus;
  const category = tier === null ? null : t(`shell.tier.${tier}`).toLocaleLowerCase(locale);
  const one = questions === 1 ? '.one' : '';

  const title =
    kind === 'done'
      ? t('decisions.focus.done')
      : kind === 'next'
        ? t('decisions.focus.next', { title: text.title(first!) })
        : category === null
          ? t(`decisions.focus.doNow.mixed${one}`, { count: questions })
          : t(`decisions.focus.doNow${one}`, { count: questions, category });

  return (
    <section className="ds-decisions__focus" aria-labelledby="ds-decisions-focus-title">
      <div className="ds-decisions__focus-text">
        <h2 id="ds-decisions-focus-title" className="ds-decisions__focus-title">
          {title}
        </h2>
        {kind !== 'done' && (
          <p className="ds-decisions__focus-line">
            {atRisk && (
              <span className="ds-decisions__inline">
                <span>{t('decisions.focus.atRisk')}</span>
                <Amount cents={atRisk.cents} currency={atRisk.currency} locale={locale} align="start" label={t('decisions.focus.atRisk')} />
              </span>
            )}
            <span>{t(minutes === 1 ? 'decisions.focus.minutes.one' : 'decisions.focus.minutes', { minutes })}</span>
          </p>
        )}
      </div>
      {kind === 'done' ? (
        <Button hierarchy="cta" onClick={onContinue}>
          {t('decisions.done.next')}
        </Button>
      ) : (
        <Button hierarchy="cta" onClick={() => onStart(first!.id)}>
          {t('decisions.focus.start', { category: t(`shell.tier.${first!.tier}`) })}
        </Button>
      )}
    </section>
  );
}
