import { forwardRef } from 'react';
import { Amount, Button, Tag } from '../../components';
import { VIEW_TITLE_KEYS } from '../../app/titles';
import type { SelectionTarget } from '../../app/Navigation';
import { useProfile, useT } from '../../profile';
import { useCount, useOpenLineage } from '../books/shared/parts';
import type { ViewReply } from './reply';
import './views.css';

interface Props {
  reply: ViewReply;
  /** Whether it is the newest message: older ones keep their facts but not their buttons. */
  latest: boolean;
  saved: boolean;
  onShow: (reply: ViewReply) => void;
  onSave: (reply: ViewReply) => void;
  onChoose: (reply: ViewReply, partnerId: string, name: string) => void;
  /** Every partner that fits (decision 209); offered when the question has more than one. */
  onChooseAll?: (reply: ViewReply, label: string) => void;
}

const quote = (words: string[], t: ReturnType<typeof useT>) => words.map((word) => t('views.reply.quote', { word })).join(', ');

/** One answer of the chat overlay to a sentence: what it understood, what it could not place, what matches. */
export const ViewReplyView = forwardRef<HTMLElement, Props>(function ViewReplyView({ reply, latest, saved, onShow, onSave, onChoose, onChooseAll }, ref) {
  const t = useT();
  const { locale } = useProfile();
  const count = useCount();
  const openLineage = useOpenLineage();
  const screen = t(VIEW_TITLE_KEYS[reply.view]);

  if (reply.kind === 'nothing') {
    return (
      <article ref={ref} tabIndex={-1} className="ds-guide__turn ds-views__reply">
        <p className="ds-guide__lead">{t('views.reply.nothing', { words: quote(reply.unknown, t) })}</p>
        <p className="ds-guide__line">{t('views.reply.nothing.hint', { example: t('views.reply.example') })}</p>
      </article>
    );
  }

  const asking = reply.question !== null;
  const lead = asking
    ? t('views.reply.ask', { word: reply.question!.word, count: reply.question!.candidates.length })
    : reply.totalsOnly
      ? t('views.reply.totalsOnly')
      : reply.unfiltered
        ? t('views.reply.unfiltered', { screen })
        : reply.applied
          ? t('views.reply.set', { screen })
          : t('views.reply.offer', { screen });

  const open = (target: SelectionTarget) => () => openLineage(target);

  return (
    <article ref={ref} tabIndex={-1} className="ds-guide__turn ds-views__reply">
      <p className="ds-guide__lead">{lead}</p>

      {asking && latest && (
        <div className="ds-guide__options">
          {onChooseAll && reply.question!.candidates.length > 1 && (
            <Button size="sm" hierarchy="primary" onClick={() => onChooseAll(reply, t('views.reply.all', { count: reply.question!.candidates.length }))}>
              {t('views.reply.all', { count: reply.question!.candidates.length })}
            </Button>
          )}
          {reply.question!.candidates.map((candidate) => (
            <Button key={candidate.id} size="sm" hierarchy="secondary" onClick={() => onChoose(reply, candidate.id, candidate.name)}>
              {t('views.reply.candidate', { name: candidate.name, id: candidate.id })}
            </Button>
          ))}
        </div>
      )}

      <ul className="ds-views__chips" aria-label={t('views.reply.chips')}>
        {reply.chips.map((chip, index) => (
          <li key={`${chip.kind}:${index}`}>
            <Tag size="sm">{chip.text}</Tag>
          </li>
        ))}
      </ul>

      {reply.unknown.length > 0 && <p className="ds-guide__line">{t('views.reply.unknown', { words: quote(reply.unknown, t) })}</p>}
      {reply.skipped.length > 0 && !asking && <p className="ds-guide__line ds-views__muted">{t('views.reply.skipped', { chips: reply.skipped.join(', ') })}</p>}

      {!asking && (
        <dl className="ds-guide__amounts">
          <div className="ds-guide__amount">
            <dt className="ds-guide__amount-label">{t('views.reply.count')}</dt>
            <dd className="ds-guide__amount-value">{count(reply.count)}</dd>
          </div>
          {reply.totals.map((total) => (
            <div key={`${total.labelKey}:${total.currency}`} className="ds-guide__amount">
              <dt className="ds-guide__amount-label">{t(total.labelKey)}</dt>
              <dd className="ds-guide__amount-value">
                <Amount
                  cents={total.cents}
                  currency={total.currency}
                  locale={locale}
                  align="start"
                  state={total.provisional ? 'provisional' : 'final'}
                  stateLabel={total.provisional ? t('books.provisional') : undefined}
                  label={total.lineage ? t(total.labelKey) : undefined}
                  onOpen={total.lineage ? open(total.lineage) : undefined}
                />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {!asking && reply.otherCurrency > 0 && <p className="ds-guide__line ds-views__muted">{t(reply.target === 'invoices' ? 'books.invoices.othercurrency' : 'books.bank.othercurrency', { count: count(reply.otherCurrency) })}</p>}
      {!asking && reply.noTotalKey && <p className="ds-guide__line ds-views__muted">{t(reply.noTotalKey)}</p>}
      {!asking && reply.withoutAmount > 0 && <p className="ds-guide__line ds-views__muted">{t('views.reply.withoutAmount', { count: count(reply.withoutAmount) })}</p>}
      {!asking && reply.count === 0 && <p className="ds-guide__line">{reply.loosen ? t('views.reply.empty.loosen', { chip: reply.loosen }) : t('views.reply.empty')}</p>}

      {latest && !asking && (
        <div className="ds-guide__options">
          {!reply.applied && reply.canOpen && (
            <Button size="sm" hierarchy="primary" onClick={() => onShow(reply)}>
              {t(reply.unfiltered ? 'views.reply.open' : 'views.reply.show', { screen })}
            </Button>
          )}
          {reply.canOpen && !reply.unfiltered && !saved && (
            <Button size="sm" hierarchy="secondary" onClick={() => onSave(reply)}>
              {t('views.reply.save')}
            </Button>
          )}
        </div>
      )}
      {!asking && saved && <p className="ds-guide__line ds-views__muted">{t('views.reply.saved')}</p>}
    </article>
  );
});
