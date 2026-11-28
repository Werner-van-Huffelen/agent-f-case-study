import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAppData } from '../../app/AppData';
import { Badge, Button, Icon } from '../../components';
import { urgencyCounts } from '../arrival/overview';
import { titleParams } from '../decisions/model';
import { formatMoney, toCents } from '../../data/money';
import { useProfile, useT } from '../../profile';
import './intro.css';

const STEPS = ['sorted', 'evidence', 'decide', 'ask'] as const;
/** The scripted chat (decision 162): ask about one invoice, answer, then the same issue on more invoices. */
type ChatStage = 'asked' | 'answered' | 'done';
const BULK = ['all', 'oneByOne', 'later'] as const;
type Bulk = (typeof BULK)[number];
type Step = (typeof STEPS)[number];
const LABELS = ['doNow', 'next', 'canWait'] as const;
type Label = (typeof LABELS)[number];
const COLOR: Record<Label, 'error' | 'warning' | 'blue'> = { doNow: 'error', next: 'warning', canWait: 'blue' };

/**
 * How the review works (decision 158): shown the first time the review opens after the onboarding, before
 * the conversation, so the first question doesn't come out of nowhere. Three steps, each with a small
 * live demo built from this customer's data: how the questions are sorted (pick an urgency on the bar),
 * that every question carries its evidence (open it on the first real question) and that an answer shows
 * its effect before anything changes (pick one of its real answers; nothing is recorded here).
 */
export function ReviewIntro({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  const t = useT();
  const profile = useProfile();
  const { books, groups } = useAppData();
  const [step, setStep] = useState<Step>('sorted');
  const [label, setLabel] = useState<Label>('doNow');
  const [evidence, setEvidence] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [stage, setStage] = useState<ChatStage>('asked');
  const [answer, setAnswer] = useState<string | null>(null);
  const [bulk, setBulk] = useState<Bulk | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  // The newest exchange in view, as in a chat.
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [stage, listOpen]);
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
  // For the chat demo: a real set where one answer fits many, and its first invoice.
  const batch = groups.filter((g) => g.canApplyToAll && g.suggestedOption !== null).sort((a, b) => b.count - a.count)[0];
  const batchDecision = batch ? books.decisionById.get(batch.decisionIds[0]) : undefined;
  const invoiceOf = (decisionId: string) => {
    const ref = books.decisionById.get(decisionId)?.references.find((r) => r.invoice);
    return ref?.invoice ? books.invoiceById.get(ref.invoice) : undefined;
  };
  const chatInvoice = batch ? invoiceOf(batch.decisionIds[0]) : undefined;
  const others = batch ? batch.decisionIds.slice(1).map(invoiceOf).filter((i): i is NonNullable<typeof i> => i !== undefined) : [];
  const money = (amount: { amount: string; currency: string }) => formatMoney(toCents(amount.amount), amount.currency, profile.locale);
  const chosen = batchDecision?.options.find((o) => o.id === answer);
  const restartChat = () => {
    setStage('asked');
    setAnswer(null);
    setBulk(null);
    setListOpen(false);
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
        <p key={label} className="ds-ri__explain" aria-live="polite">{t(`reviewIntro.sorted.${label}`)}</p>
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
    ask: batch && batchDecision && chatInvoice ? (
      <div className="ds-ri__card ds-ri__chat">
        <div ref={threadRef} className="ds-ri__thread" aria-live="polite">
          <p className="ds-ri__bubble ds-ri__bubble--guide">
            {t('reviewIntro.chat.question', { invoice: chatInvoice.id, partner: chatInvoice.partner_name, difference: batchDecision.amount_affected ? money(batchDecision.amount_affected) : '' })}
          </p>
          {stage !== 'asked' && chosen && (
            <>
              <p className="ds-ri__bubble ds-ri__bubble--you">{chosen.label}</p>
              <p className="ds-ri__bubble ds-ri__bubble--guide">{t('reviewIntro.chat.answered', { effect: chosen.effect })}</p>
              <div className="ds-ri__bubble ds-ri__bubble--guide ds-ri__bubble--more">
                <p>{t('reviewIntro.chat.more', { count: others.length })}</p>
                <Button hierarchy="secondary" size="sm" iconLeading={<Icon name="file-02" size={14} />} aria-expanded={listOpen} onClick={() => setListOpen((v) => !v)}>
                  {t(listOpen ? 'reviewIntro.chat.hideInvoices' : 'reviewIntro.chat.showInvoices', { count: others.length })}
                </Button>
                {listOpen && (
                  <ul className="ds-ri__invoices">
                    {others.slice(0, 3).map((inv) => (
                      <li key={inv.id}>
                        <span>{inv.id}</span>
                        <span className="ds-ri__muted">{inv.partner_name}</span>
                      </li>
                    ))}
                    {others.length > 3 && <li className="ds-ri__muted">{t('reviewIntro.chat.andMore', { count: others.length - 3 })}</li>}
                  </ul>
                )}
              </div>
            </>
          )}
          {stage === 'done' && bulk && (
            <>
              <p className="ds-ri__bubble ds-ri__bubble--you">{t(`reviewIntro.chat.bulk.${bulk}`, { count: others.length })}</p>
              <p className="ds-ri__bubble ds-ri__bubble--guide">{t(`reviewIntro.chat.bulk.${bulk}.reply`, { count: others.length, answer: chosen?.label ?? '' })}</p>
            </>
          )}
        </div>
        <div className="ds-ri__dock">
          {stage === 'done' ? (
            <Button hierarchy="link-gray" size="sm" iconLeading={<Icon name="refresh-cw-01" size={14} />} onClick={restartChat}>
              {t('reviewIntro.chat.again')}
            </Button>
          ) : (
            <>
              <span className="ds-ri__dock-label">{t('review.dock.answers')}</span>
              <div className="ds-ri__answers">
                {stage === 'asked'
                  ? batchDecision.options.map((o) => (
                      <button key={o.id} type="button" className={o.id === batch.suggestedOption ? 'ds-ri__answer ds-ri__answer--suggested' : 'ds-ri__answer'} onClick={() => { setAnswer(o.id); setStage('answered'); }}>
                        {o.label}
                        {o.id === batch.suggestedOption && <span className="ds-ri__suggested">{t('reviewIntro.chat.suggested')}</span>}
                      </button>
                    ))
                  : BULK.map((k) => (
                      <button key={k} type="button" className={k === 'all' ? 'ds-ri__answer ds-ri__answer--suggested' : 'ds-ri__answer'} onClick={() => { setBulk(k); setStage('done'); }}>
                        {t(`reviewIntro.chat.bulk.${k}`, { count: others.length })}
                      </button>
                    ))}
              </div>
            </>
          )}
        </div>
        <div className="ds-ri__composer" aria-hidden="true">
          <span>{t('reviewIntro.ask.placeholder')}</span>
          <Icon name="arrow-up" size={16} />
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
      <div className="ds-ri__right">
        {/* A new step's demo enters afresh (decision 170): the key restarts its animation. */}
        <div key={step} className="ds-ri__stage">{demo[step]}</div>
      </div>
    </div>
  );
}
