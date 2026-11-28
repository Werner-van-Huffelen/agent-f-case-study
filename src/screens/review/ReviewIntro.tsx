import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAppData } from '../../app/AppData';
import { Badge, Button, Icon } from '../../components';
import { useT } from '../../profile';
import { urgencyCounts } from '../arrival/overview';
import { titleParams } from '../decisions/model';
import './intro.css';

const STEPS = ['sorted', 'evidence', 'decide', 'ask'] as const;
const ASKS = ['why', 'effect', 'batch', 'filter'] as const;
type Ask = (typeof ASKS)[number];
type Step = (typeof STEPS)[number];
const LABELS = ['doNow', 'next', 'canWait'] as const;
type Label = (typeof LABELS)[number];
const COLOR: Record<Label, 'error' | 'warning' | 'gray'> = { doNow: 'error', next: 'warning', canWait: 'gray' };

/**
 * How the review works (decision 158): shown the first time the review opens after the onboarding, before
 * the conversation, so the first question doesn't come out of nowhere. Three steps, each with a small
 * live demo built from this customer's data: how the questions are sorted (pick an urgency on the bar),
 * that every question carries its evidence (open it on the first real question) and that an answer shows
 * its effect before anything changes (pick one of its real answers; nothing is recorded here).
 */
export function ReviewIntro({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  const t = useT();
  const { books, groups } = useAppData();
  const [step, setStep] = useState<Step>('sorted');
  const [label, setLabel] = useState<Label>('doNow');
  const [evidence, setEvidence] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [asked, setAsked] = useState<Ask[]>([]);
  const threadRef = useRef<HTMLDivElement>(null);
  // The newest exchange in view, as in a chat.
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [asked]);
  const index = STEPS.indexOf(step);
  const urgency = urgencyCounts(groups);
  const total = urgency.doNow + urgency.next + urgency.canWait;

  const first = groups[0];
  const decision = first ? books.decisionById.get(first.decisionIds[0]) : undefined;
  const title = first ? t(first.titleKey, titleParams(books, first)) : '';
  const why = first ? t(first.whyKey, titleParams(books, first)) : '';
  // Where the first question comes from: the record it points at, in words.
  const reference = decision?.references[0];
  const partner = reference?.partner ? books.partnerById.get(reference.partner) : undefined;
  const source = reference?.file
    ? t('reviewIntro.evidence.row', { row: reference.row ?? '', file: reference.file })
    : partner
      ? t('reviewIntro.evidence.row', { row: partner.source.row, file: partner.source.file })
      : null;
  const option = decision?.options.find((o) => o.id === picked);
  // For the chat demo: the answer the review would suggest, and a set that can be answered in one go.
  const suggestedOption = decision?.options.find((o) => o.id === (first?.suggestedOption ?? decision?.suggested_option)) ?? decision?.options[0];
  // Only a set that can be answered at once AND shares one suggestion, as the reply says.
  const batch = groups.filter((g) => g.canApplyToAll && g.suggestedOption !== null).sort((a, b) => b.count - a.count)[0];
  const reply: Record<Ask, string> = {
    why,
    effect: suggestedOption ? t('reviewIntro.ask.effect.reply', { answer: suggestedOption.label, effect: suggestedOption.effect }) : '',
    batch: batch ? t('reviewIntro.ask.batch.reply', { count: batch.count }) : t('reviewIntro.ask.batch.none'),
    filter: t('reviewIntro.ask.filter.reply'),
  };

  const demo: Record<Step, ReactNode> = {
    sorted: (
      <div className="ds-ri__card">
        <p className="ds-ri__card-title">{t('reviewIntro.sorted.demo', { count: total })}</p>
        <div className="ds-ri__bar" aria-hidden="true">
          {LABELS.flatMap((l) => Array.from({ length: urgency[l] }, (_, i) => <span key={`${l}-${i}`} className={['ds-ri__tick', `ds-ri__tick--${l}`, l === label ? 'ds-ri__tick--on' : ''].join(' ')} />))}
        </div>
        <div className="ds-ri__chips" role="radiogroup" aria-label={t('reviewIntro.sorted.pick')}>
          {LABELS.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={l === label} className={l === label ? `ds-ri__chip ds-ri__chip--on ds-ri__chip--${l}` : `ds-ri__chip ds-ri__chip--${l}`} onClick={() => setLabel(l)}>
              <span className="ds-ri__dot" aria-hidden="true" />
              {t(`urgency.label.${l}`)}
              <span className="ds-ri__chip-count">{urgency[l]}</span>
            </button>
          ))}
        </div>
        <p className="ds-ri__explain" aria-live="polite">{t(`reviewIntro.sorted.${label}`)}</p>
      </div>
    ),
    evidence: first ? (
      <div className="ds-ri__card">
        <p className="ds-ri__badges">
          <Badge size="sm" color={COLOR[first.label]}>{t(`urgency.label.${first.label}`)}</Badge>
        </p>
        <p className="ds-ri__question">{title}</p>
        {evidence ? (
          <div className="ds-ri__evidence" aria-live="polite">
            <p>{why}</p>
            {source && (
              <p className="ds-ri__source">
                <Icon name="file-02" size={14} /> {source}
              </p>
            )}
          </div>
        ) : (
          <Button hierarchy="secondary" size="sm" iconLeading={<Icon name="search-md" size={14} />} onClick={() => setEvidence(true)}>
            {t('reviewIntro.evidence.show')}
          </Button>
        )}
      </div>
    ) : null,
    decide: decision ? (
      <div className="ds-ri__card">
        <p className="ds-ri__question">{title}</p>
        <div className="ds-ri__answers" role="radiogroup" aria-label={t('reviewIntro.decide.pick')}>
          {decision.options.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={o.id === picked} className={o.id === picked ? 'ds-ri__answer ds-ri__answer--on' : 'ds-ri__answer'} onClick={() => setPicked(o.id)}>
              {o.id === picked && <Icon name="check" size={14} />}
              {o.label}
            </button>
          ))}
        </div>
        {option ? (
          <div className="ds-ri__effect" aria-live="polite">
            <p className="ds-ri__effect-head">
              <span className="ds-ri__card-title">{t('reviewIntro.decide.effect')}</span>
              <Badge size="sm" color="gray">{t('reviewIntro.decide.preview')}</Badge>
            </p>
            <p>{option.effect}</p>
            <p className="ds-ri__muted">
              <Icon name="refresh-cw-01" size={14} /> {t('reviewIntro.decide.undo')}
            </p>
          </div>
        ) : (
          <p className="ds-ri__muted">{t('reviewIntro.decide.hint')}</p>
        )}
      </div>
    ) : null,
    ask: first ? (
      <div className="ds-ri__card ds-ri__chat">
        <div ref={threadRef} className="ds-ri__thread" aria-live="polite">
          <p className="ds-ri__bubble ds-ri__bubble--guide">{title}</p>
          {asked.map((a) => (
            <div key={a} className="ds-ri__exchange">
              <p className="ds-ri__bubble ds-ri__bubble--you">{t(`reviewIntro.ask.${a}`)}</p>
              <p className="ds-ri__bubble ds-ri__bubble--guide">{reply[a]}</p>
            </div>
          ))}
        </div>
        {decision && (
          <div className="ds-ri__dock">
            <span className="ds-ri__dock-label">{t('review.dock.answers')}</span>
            <div className="ds-ri__answers">
              {decision.options.map((o) => (
                <span key={o.id} className={o.id === suggestedOption?.id ? 'ds-ri__answer ds-ri__answer--static ds-ri__answer--on' : 'ds-ri__answer ds-ri__answer--static'}>{o.label}</span>
              ))}
            </div>
          </div>
        )}
        <div className="ds-ri__composer" aria-hidden="true">
          <span>{t('reviewIntro.ask.placeholder')}</span>
          <Icon name="arrow-up" size={16} />
        </div>
        <div className="ds-ri__suggestions" role="group" aria-label={t('reviewIntro.ask.try')}>
          {ASKS.filter((a) => !asked.includes(a)).map((a) => (
            <button key={a} type="button" className="ds-ri__suggestion" onClick={() => setAsked((list) => [...list, a])}>
              {t(`reviewIntro.ask.${a}`)}
            </button>
          ))}
        </div>
      </div>
    ) : null,
  };

  return (
    <div className="ds-ri" role="region" aria-labelledby="ds-ri-title">
      <div className="ds-ri__left">
        <p className="ds-ri__eyebrow">{t('reviewIntro.eyebrow')}</p>
        <h2 id="ds-ri-title" className="ds-ri__title">{t('reviewIntro.title')}</h2>
        <p className="ds-ri__lead">{t('reviewIntro.lead')}</p>
        <ol className="ds-ri__steps">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button type="button" className={['ds-ri__step', i === index ? 'ds-ri__step--now' : '', i < index ? 'ds-ri__step--done' : ''].filter(Boolean).join(' ')} aria-current={i === index ? 'step' : undefined} onClick={() => setStep(s)}>
                <span className="ds-ri__step-number" aria-hidden="true">{i < index ? <Icon name="check" size={12} /> : i + 1}</span>
                <span className="ds-ri__step-text">
                  <span className="ds-ri__step-title">{t(`reviewIntro.${s}.title`)}</span>
                  {i === index && <span className="ds-ri__step-line">{t(`reviewIntro.${s}.line`)}</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className="ds-ri__actions">
          {index < STEPS.length - 1 ? (
            <>
              <Button hierarchy="primary" iconTrailing={<Icon name="arrow-right" size={16} />} onClick={() => setStep(STEPS[index + 1])}>
                {t('reviewIntro.next')}
              </Button>
              <Button hierarchy="link-gray" onClick={onSkip}>{t('reviewIntro.skip')}</Button>
            </>
          ) : (
            <>
              <Button hierarchy="cta" iconTrailing={<Icon name="arrow-right" size={16} />} onClick={onStart}>
                {t('reviewIntro.start')}
              </Button>
              <Button hierarchy="link-gray" onClick={() => setStep(STEPS[index - 1])}>{t('onboarding.back')}</Button>
            </>
          )}
        </div>
      </div>
      <div className="ds-ri__right">{demo[step]}</div>
    </div>
  );
}
