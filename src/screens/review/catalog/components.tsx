import { Fragment, useMemo } from 'react';
import type { ReactNode } from 'react';
import { createComponentImplementation } from '@a2ui/react';
import { Catalog } from '@a2ui/web_core';
import { Badge, Button, Disclosure, Icon, InputField, ProgressBar, Tag, TextareaField } from '../../../components';
import { Masked } from '../../books/shared/parts';
import { useAppData } from '../../../app/AppData';
import { useApp, usePermissions } from '../../../app/AppState';
import { checkCountry, checkVatId, decisionEffect, partnerOf } from '../../../domain';
import { useT } from '../../../profile';
import { AnsweredRow, RecordPicker as RecordTable, Subject } from '../../decisions/Answered';
import { useCountryName } from '../../decisions/country';
import { Effect, EffectLine } from '../../decisions/Effect';
import { EvidenceBlocks } from '../../decisions/Evidence';
import { Figure } from '../../decisions/Figure';
import { combineEffects } from '../../decisions/model';
import type { Cluster } from '../../decisions/model';
import { useDecisionText } from '../../decisions/text';
import { MatchView } from '../MatchView';
import {
  APIS,
  ActionsApi,
  AnswerPreviewApi,
  AnsweredItemApi,
  BatchOfferApi,
  BriefingApi,
  CATALOG_ID,
  ComposerApi,
  EffectCardApi,
  EvidenceListApi,
  ExplanationApi,
  FoldApi,
  GlanceApi,
  ContextQuestionsApi,
  LearnRuleApi,
  MatchingApi,
  QuestionCardApi,
  RecordPickerApi,
  RecordsApi,
  StackApi,
  SuggestionsApi,
  TextApi,
} from './api';
import { useEditable, useIsLive } from './context';

type Shown = { cents: number; currency: string; label: string; target?: { kind: string; id: string } };

/** An amount of the thread: opens its lineage where it has one. Never formatted by hand. */
function Money({ amount }: { amount: Shown }) {
  return <Figure cents={amount.cents} currency={amount.currency} label={amount.label} target={amount.target as never} />;
}

type Row = { label: string; text?: string; amount?: Shown };

function Rows({ rows }: { rows: Row[] }) {
  return (
    <dl className="ds-review__facts">
      {rows.map((row, index) => (
        <div key={`${row.label}:${index}`} className="ds-review__fact">
          <dt className="ds-review__fact-label">{row.label}</dt>
          <dd className="ds-review__fact-value">
            {row.text}
            {row.amount && <Money amount={row.amount} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The effect on one line, and the table behind a toggle. */
function EffectBlock({ effect }: { effect: Parameters<typeof EffectLine>[0]['effect'] }) {
  const t = useT();
  return (
    <div className="ds-review__effect">
      <EffectLine effect={effect} />
      <Disclosure label={t('decisions.effect.title')}>
        <Effect effect={effect} hideTitle />
      </Disclosure>
    </div>
  );
}

// ---- layout and words ------------------------------------------------------------------------------------------------

/** A child list holds ids, or ids with the data path they are built under. */
type ChildRef = string | { id: string; basePath?: string };
const refs = (list: unknown): { id: string; basePath?: string }[] => (list as ChildRef[]).map((child) => (typeof child === 'string' ? { id: child } : child));

export const Stack = createComponentImplementation(StackApi, ({ props, buildChild }) => (
  <div className="ds-review__stack">
    {refs(props.children).map((child) => (
      <div key={child.id} className="ds-review__item">
        {buildChild(child.id, child.basePath)}
      </div>
    ))}
  </div>
));

export const Text = createComponentImplementation(TextApi, ({ props }) => <p className={`ds-review__text ds-review__text--${props.variant ?? 'body'}`}>{props.text}</p>);

export const Fold = createComponentImplementation(FoldApi, ({ props, buildChild }) => (
  <Disclosure label={String(props.label)} defaultOpen={props.open === true}>
    <ul className="ds-decisions__done-rows">
      {refs(props.children).map((child) => (
        <li key={child.id} className="ds-review__fold-item">
          {buildChild(child.id, child.basePath)}
        </li>
      ))}
    </ul>
  </Disclosure>
));

const BUTTON_SIZE = 'md' as const;

/** A button's action, called without the click: the renderer would take the event for its options. */
const press = (action: () => unknown) => () => {
  void action();
};

export const Actions = createComponentImplementation(ActionsApi, ({ props }) => {
  const live = useIsLive();
  if (!live) return null;
  return (
    <div className="ds-review__actions">
      {props.actions.map((action) => (
        <Button key={action.label} hierarchy={action.hierarchy} size={BUTTON_SIZE} onClick={press(action.onPress)}>
          {action.label}
        </Button>
      ))}
    </div>
  );
});

// ---- the briefing -----------------------------------------------------------------------------------------------------

export const Briefing = createComponentImplementation(BriefingApi, ({ props }) => {
  const live = useIsLive();
  return (
    <section className="ds-review__briefing" aria-label={props.title}>
      {props.title && (
        <header className="ds-review__briefing-head">
          <h3 className="ds-review__briefing-title">{props.title}</h3>
          {props.total && <span className="ds-review__muted">{props.total}</span>}
        </header>
      )}
      <ul className="ds-review__briefing-rows">
        {props.rows.map((row, i) => (
          <li key={row.key} className={`ds-review__briefing-row ds-review__briefing-row--${row.tone}`}>
            <span className="ds-review__briefing-what">
              <Badge size="sm" color={row.tone}>
                {row.label}
              </Badge>
              <span className="ds-review__briefing-count">{row.questions}</span>
            </span>
            {props.shares?.[i] && (
              <progress className="ds-review__briefing-share" value={props.shares[i].value} max={props.shares[i].max} aria-hidden="true" />
            )}
            <span className="ds-review__briefing-money">
              {row.amount ? (
                <>
                  <span className="ds-review__briefing-small">{row.amount.label}</span>
                  <Money amount={row.amount} />
                </>
              ) : (
                <span className="ds-review__muted">{row.note}</span>
              )}
            </span>
            <span className="ds-review__briefing-time">{row.minutes}</span>
          </li>
        ))}
      </ul>
      {(props.waiting || (live && props.startLabel && props.onStart)) && (
        <footer className="ds-review__briefing-foot">
          {live && props.startLabel && props.onStart && (
            <Button hierarchy="cta" onClick={press(props.onStart)}>
              {props.startLabel}
            </Button>
          )}
          {props.waiting && <p className="ds-review__muted">{props.waiting}</p>}
        </footer>
      )}
    </section>
  );
});

// ---- a question -----------------------------------------------------------------------------------------------------------

export const QuestionCard = createComponentImplementation(QuestionCardApi, ({ props }) => {
  const live = useIsLive();
  const editable = useEditable();
  return (
    <article className="ds-review__card" aria-label={props.title}>
      <header className="ds-review__card-head">
        <Badge size="sm" color={props.urgency.tone}>
          {props.urgency.label}
        </Badge>
        <Tag size="sm">{props.category}</Tag>
        {props.position && <span className="ds-review__muted">{props.position}</span>}
      </header>
      <h3 className="ds-review__card-title">{props.title}</h3>
      {props.decisionId !== undefined && (
        <p className="ds-review__subject">
          <Subject decisionId={props.decisionId} withLineage />
        </p>
      )}
      {props.prompt && <p className="ds-review__text">{props.prompt}</p>}
      {props.batchNote && <p className="ds-review__text">{props.batchNote}</p>}
      {props.note && <p className="ds-review__text">{props.note}</p>}
      {props.waits && (
        <p className="ds-review__text ds-review__waits">
          {props.waits.label}{' '}
          {props.waits.links.map((link, index) => (
            <span key={link.label}>
              {index > 0 && ', '}
              {live ? (
                <Button hierarchy="link-color" size="sm" onClick={press(link.onPress)}>
                  {link.label}
                </Button>
              ) : (
                link.label
              )}
            </span>
          ))}
        </p>
      )}
      <div className="ds-review__sand">
        {props.details.length > 0 && <Rows rows={props.details} />}
        {props.suggestion ? (
          <>
            <p className="ds-review__text ds-review__text--strong">{props.suggestion.sentence}</p>
            <p className="ds-review__muted">{props.suggestion.source}</p>
          </>
        ) : (
          <p className="ds-review__text">{props.noSuggestion}</p>
        )}
      </div>
      {editable && (
        <Button hierarchy="secondary" size={BUTTON_SIZE} onClick={press(props.onRecords)}>
          {props.recordsLabel}
        </Button>
      )}
    </article>
  );
});

/** The answers above the chatbox. The suggested one is the screen's coral button and takes the focus when a question arrives. */
export const Suggestions = createComponentImplementation(SuggestionsApi, ({ props }) => {
  const editable = useEditable();
  if (!editable || props.buttons.length === 0) return null;
  return (
    <div className="ds-review__suggestions" role="group" aria-label={props.label}>
      {props.buttons.map((button, index) => (
        <Button key={`${index}:${button.label}`} hierarchy={button.hierarchy} size={BUTTON_SIZE} data-autofocus={button.focus ? '' : undefined} onClick={press(button.onPress)}>
          {button.label}
        </Button>
      ))}
    </div>
  );
});

/** The questions under the chatbox. */
export const ContextQuestions = createComponentImplementation(ContextQuestionsApi, ({ props }) => {
  const editable = useEditable();
  if (!editable || props.questions.length === 0) return null;
  return (
    <ul className="ds-askbox__chips" aria-label={props.label}>
      {props.questions.map((question) => (
        <li key={question.label}>
          <button type="button" className="ds-askbox__chip" onClick={press(question.onPress)}>
            {question.label}
          </button>
        </li>
      ))}
    </ul>
  );
});

/** What we found for a question: the partner, payment or invoice it points at, each with its source row. */
export const Records = createComponentImplementation(RecordsApi, ({ props }) => <EvidenceBlocks decisionId={props.decisionId} />);

/** The effect of an answer that was picked among the others, with the way to confirm it or go back. */
export const AnswerPreview = createComponentImplementation(AnswerPreviewApi, ({ props }) => {
  const live = useIsLive();
  return (
    <section className="ds-review__step" aria-label={props.lead}>
      {/* One title, the effect as plain sentences, what the data doesn't show as a quiet note (decision 127). */}
      <h3 className="ds-review__card-title">{props.lead}</h3>
      <Effect effect={props.effect} hideTitle />
      {live && (
        <div className="ds-review__actions">
          <Button hierarchy="cta" data-autofocus="" onClick={press(props.onConfirm)}>
            {props.confirmLabel}
          </Button>
          <Button hierarchy="secondary" onClick={press(props.onBack)}>
            {props.backLabel}
          </Button>
        </div>
      )}
    </section>
  );
});

/** The open invoices or credit notes an answer can point at. Confirm waits for the pick. */
export const RecordPicker = createComponentImplementation(RecordPickerApi, ({ props }) => {
  const live = useIsLive();
  const { books } = useAppData();
  const picked = typeof props.picked === 'string' && props.picked !== '' ? props.picked : null;
  const setPicked = (props as unknown as { setPicked: (value: string) => void }).setPicked;
  const effect = useMemo(() => (picked === null ? null : combineEffects([decisionEffect(books, props.decisionId, props.option, { recordId: picked })])), [books, props.decisionId, props.option, picked]);
  return (
    <section className="ds-review__step" aria-label={props.title}>
      <h3 className="ds-review__card-title">{props.title}</h3>
      <RecordTable decisionId={props.decisionId} option={props.option} value={picked} onPick={setPicked} />
      {effect && <EffectBlock effect={effect} />}
      {live && (
        <div className="ds-review__actions">
          <Button hierarchy="cta" disabled={picked === null} onClick={press(props.onConfirm)}>
            {props.confirmLabel}
          </Button>
          <Button hierarchy="secondary" onClick={press(props.onBack)}>
            {props.backLabel}
          </Button>
        </div>
      )}
    </section>
  );
});

/** What the agent needs typed: a VAT id, a country code, or the e-mail to the customer (simulated; nothing is sent). */
export const Composer = createComponentImplementation(ComposerApi, ({ props }) => {
  const t = useT();
  const live = useIsLive();
  const { books } = useAppData();
  const countryName = useCountryName();
  const decision = books.decisionById.get(props.decisionId)!;
  const partnerId = partnerOf(books, decision);
  const partner = partnerId ? books.partnerById.get(partnerId) : undefined;
  const setters = props as unknown as { setValue: (v: string) => void; setTo: (v: string) => void; setSubject: (v: string) => void; setBody: (v: string) => void };
  const value = typeof props.value === 'string' ? props.value : '';
  const to = typeof props.to === 'string' ? props.to : '';
  const subject = typeof props.subject === 'string' ? props.subject : '';
  const body = typeof props.body === 'string' ? props.body : '';
  const kind = props.kind;
  const vat = kind === 'vatId' ? checkVatId(value, partner?.country ?? null) : null;
  const country = kind === 'country' ? checkCountry(value) : null;
  const valid = kind === 'email' ? to.trim() !== '' && subject.trim() !== '' : (vat?.valid ?? country?.valid) === true;
  const touched = value !== '';
  const problem =
    touched && vat !== null && !vat.valid
      ? t(vat.problem.key, { ...vat.problem.params, countryName: countryName(partner?.country ?? null) })
      : touched && country !== null && !country.valid
        ? t('guide.overlay.country.error')
        : undefined;
  const confirm = () => {
    if (valid) void props.onConfirm();
  };
  return (
    <section className="ds-review__step" aria-label={props.prompt}>
      <p className="ds-review__text ds-review__text--strong">{props.prompt}</p>
      {kind === 'email' ? (
        <div className="ds-review__fields">
          <InputField label={t('guide.overlay.mail.to')} value={to} onChange={(e) => setters.setTo(e.target.value)} />
          <InputField label={t('guide.overlay.mail.subject')} value={subject} onChange={(e) => setters.setSubject(e.target.value)} />
          <TextareaField label={t('guide.overlay.mail.body')} value={body} rows={9} onChange={(e) => setters.setBody(e.target.value)} hintText={t('guide.overlay.mail.simulated')} />
        </div>
      ) : (
        <InputField
          label={t(`guide.overlay.${kind}.label`)}
          hintText={t(`guide.overlay.${kind}.hint`)}
          value={value}
          destructive={problem !== undefined}
          errorMessage={problem}
          onChange={(e) => setters.setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') confirm();
          }}
        />
      )}
      {props.effect && <EffectBlock effect={props.effect} />}
      {live && (
        <div className="ds-review__actions">
          <Button hierarchy="cta" disabled={!valid} onClick={confirm}>
            {props.confirmLabel}
          </Button>
          <Button hierarchy="secondary" onClick={press(props.onBack)}>
            {props.backLabel}
          </Button>
        </div>
      )}
    </section>
  );
});

// ---- facts, effects, answers ------------------------------------------------------------------------------------------

export const EvidenceList = createComponentImplementation(EvidenceListApi, ({ props }) => <Rows rows={props.rows} />);

/** The agent's explanation: paragraphs of plain sentences, the amounts in them shown by `Amount`. No bullets and no boxes. */
export const Explanation = createComponentImplementation(ExplanationApi, ({ props }) => (
  <div className="ds-review__explanation">
    {props.paragraphs.map((paragraph, index) => (
      <p key={index} className={`ds-review__text ds-review__text--${paragraph.variant ?? 'body'}`}>
        {paragraph.parts.map((part, at) => ('amount' in part ? <Money key={at} amount={part.amount} /> : <Fragment key={at}>{part.text}</Fragment>))}
      </p>
    ))}
  </div>
));

/** The compact visual of a reply: what a glance says faster than a sentence. No boxes; spacing and signal colours with their word. */
export const Glance = createComponentImplementation(GlanceApi, ({ props }) => {
  const editable = useEditable();
  const badges = [...(props.badge ? [props.badge] : []), ...(props.counts ?? [])];
  return (
    <div className="ds-review__glance">
      {badges.length > 0 && (
        <div className="ds-review__glance-badges">
          {badges.map((badge) => (
            <Badge key={badge.label} size="sm" color={badge.tone}>
              {badge.label}
            </Badge>
          ))}
        </div>
      )}
      {props.bars && (
        <div className="ds-review__bars">
          {props.bars.map((bar) => (
            <div key={bar.label} className="ds-review__bar">
              <span className="ds-review__bar-label">{bar.label}</span>
              <ProgressBar value={bar.value} max={bar.max} label={bar.text} ariaLabel={`${bar.label} ${bar.text}`} />
            </div>
          ))}
        </div>
      )}
      {props.pairs?.map((pair) => (
        <p key={pair.label} className="ds-review__pair">
          <span className="ds-review__muted">{pair.label}</span>
          <span className="ds-review__pair-before">{pair.before}</span>
          <Icon name="arrow-right" size={16} />
          <strong className="ds-review__pair-after">{pair.after}</strong>
        </p>
      ))}
      {props.links && (
        <p className="ds-review__text">
          {props.links.label}{' '}
          {props.links.links.map((link, index) => (
            <span key={link.label}>
              {index > 0 && ', '}
              {editable ? (
                <Button hierarchy="link-color" size="sm" onClick={press(link.onPress)}>
                  {link.label}
                </Button>
              ) : (
                link.label
              )}
            </span>
          ))}
        </p>
      )}
      {props.source && (
        <p className="ds-review__source">
          <Icon name="search-md" size={16} />
          <span className="ds-review__muted">{props.source.text}</span>
        </p>
      )}
    </div>
  );
});

export const EffectCard = createComponentImplementation(EffectCardApi, ({ props }) =>
  props.compact ? (
    <section aria-label={props.title}>
      <EffectBlock effect={props.effect} />
    </section>
  ) : (
    <section className="ds-review__step" aria-label={props.title}>
      <Effect effect={props.effect} hideTitle={false} />
    </section>
  ),
);

/** An answer given, as Q14's readable row with Undo; or a question the customer was asked, waiting for the reply. */
export const AnsweredItem = createComponentImplementation(AnsweredItemApi, ({ props }) => {
  const t = useT();
  const text = useDecisionText();
  const { state } = useApp();
  const { canDecide, canSeeContactDetails } = usePermissions();
  const editable = canDecide && state.signedOff === null;
  const ids = props.decisionIds;
  const records = ids.filter((id) => id in state.decisions);
  const first = records[0];
  if (first === undefined) {
    const asked = ids.find((id) => id in state.waiting);
    if (asked === undefined) return null;
    const waiting = state.waiting[asked];
    return (
      <div className="ds-review__waiting">
        <p className="ds-review__text">
          {t('review.waiting.sent', { when: text.when(waiting.at) })}{' '}
          {/* The person who just sent it may see the address (decision 170); others get it masked. */}
          {canSeeContactDetails ? <span>{waiting.to}</span> : <Masked kind="email" value={waiting.to} name={t('books.partners.email.name')} />}
        </p>
        <Disclosure label={t('decisions.waiting.show')}>
          <p className="ds-decisions__text ds-decisions__mail">
            <strong>{waiting.subject}</strong>
            {'\n'}
            {waiting.body}
          </p>
        </Disclosure>
        {editable && (
          <Button hierarchy="link-color" size="sm" onClick={press(props.onWithdraw)}>
            {t('decisions.waiting.withdraw')}
          </Button>
        )}
      </div>
    );
  }
  const record = state.decisions[first];
  const cluster: Cluster = { option: record.option, by: record.by, at: record.at, ...(record.value !== undefined ? { value: record.value } : {}), ids: records };
  return (
    <ul className="ds-decisions__done-rows">
      <AnsweredRow cluster={cluster} editable={editable} onUndo={() => void props.onUndo()} />
    </ul>
  );
});

/** A one-go answer: how many questions share it, where it comes from, what it changes, and the choice to take it or go one by one. */
export const BatchOffer = createComponentImplementation(BatchOfferApi, ({ props }) => (
  <article className="ds-review__card" aria-label={props.titles.join(', ')}>
    <h3 className="ds-review__card-title">{props.titles.join(', ')}</h3>
    <p className="ds-review__text">
      {props.countLine} <strong>{props.answer}</strong>
    </p>
    <p className="ds-review__muted">{props.source}</p>
    {props.why && <p className="ds-review__muted">{props.why}</p>}
    <EffectBlock effect={props.effect} />
  </article>
));

export const Matching = createComponentImplementation(MatchingApi, ({ props }) => {
  const live = useIsLive();
  if (live) return <MatchView kind={props.kind} embedded onClose={press(props.onDone)} />;
  return <MatchSummary kind={props.kind} />;
});

/** What a matching card settled, once the conversation has moved on. */
function MatchSummary({ kind }: { kind: 'receipts' | 'refunds' }) {
  const t = useT();
  const { state } = useApp();
  const { books } = useAppData();
  const type = kind === 'receipts' ? 'unmatched_receipt' : 'unexplained_refund';
  const ids = books.decisions.filter((d) => d.type === type).map((d) => d.id);
  const matched = ids.filter((id) => state.decisions[id] && state.decisions[id].option !== 'leave_open').length;
  const open = ids.filter((id) => state.decisions[id]?.option === 'leave_open').length;
  return (
    <article className="ds-review__card" aria-label={t(`match.title.${kind}`)}>
      <h3 className="ds-review__card-title">{t(`match.title.${kind}`)}</h3>
      <p className="ds-review__muted">{t('match.summary', { matched, open, later: ids.length - matched - open })}</p>
    </article>
  );
}

export const LearnRule = createComponentImplementation(LearnRuleApi, ({ props }) => {
  const live = useIsLive();
  return (
    <article className="ds-review__card ds-review__learn" aria-label={props.title}>
      <p className="ds-review__learn-eyebrow"><Icon name="stars-01" size={14} /> {props.title}</p>
      <p className="ds-review__learn-rule">{props.rule}</p>
      <p className="ds-review__muted">{props.note}</p>
      {live && (
        <div className="ds-review__actions">
          <Button hierarchy="cta" size={BUTTON_SIZE} onClick={press(props.onYes)}>{props.yes}</Button>
          <Button hierarchy="secondary" size={BUTTON_SIZE} onClick={press(props.onNo)}>{props.no}</Button>
        </div>
      )}
    </article>
  );
});

/** The review's catalog: every component the agent may use, with the protocol version it was written for. */
export const reviewCatalog = new Catalog(
  CATALOG_ID,
  '1.0',
  [Stack, Text, Fold, Actions, Briefing, QuestionCard, Suggestions, ContextQuestions, Records, AnswerPreview, RecordPicker, Composer, EvidenceList, Explanation, Glance, EffectCard, AnsweredItem, BatchOffer, Matching, LearnRule],
  [],
);

export type { ReactNode };
export { APIS };
