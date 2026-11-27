import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { createComponentImplementation } from '@a2ui/react';
import { Catalog } from '@a2ui/web_core';
import { Badge, Button, Disclosure, InputField, Tag, TextareaField } from '../../../components';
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
  FoldApi,
  QuestionCardApi,
  RecordPickerApi,
  StackApi,
  TextApi,
} from './api';
import { useIsLive } from './context';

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
    <section className="ds-review__briefing">
      <ul className="ds-review__briefing-rows">
        {props.rows.map((row) => (
          <li key={row.key} className="ds-review__briefing-row">
            <Badge size="sm" color={row.tone}>
              {row.label}
            </Badge>
            <span className="ds-review__briefing-count">{row.questions}</span>
            <span className="ds-review__briefing-money">
              {row.amount ? (
                <>
                  <span className="ds-review__muted">{row.amount.label}</span> <Money amount={row.amount} />
                </>
              ) : (
                <span className="ds-review__muted">{row.note}</span>
              )}
            </span>
            <span className="ds-review__muted">{row.minutes}</span>
          </li>
        ))}
      </ul>
      {props.waiting && <p className="ds-review__muted">{props.waiting}</p>}
      {live && props.startLabel && props.onStart && (
        <div className="ds-review__actions">
          <Button hierarchy="cta" onClick={press(props.onStart)}>
            {props.startLabel}
          </Button>
        </div>
      )}
    </section>
  );
});

// ---- a question -----------------------------------------------------------------------------------------------------------

export const QuestionCard = createComponentImplementation(QuestionCardApi, ({ props }) => {
  const t = useT();
  const live = useIsLive();
  const open = live && props.selected === null;
  const [lead, ...others] = props.options;
  const suggested = lead?.suggested ? lead : null;
  const rest = suggested ? others : props.options;
  // The turn's main control takes the focus: the suggested answer, or else the first answer.
  const choose = (option: (typeof props.options)[number], index = 1) => (
    <Button key={option.id} hierarchy="secondary" size={BUTTON_SIZE} data-autofocus={index === 0 ? '' : undefined} onClick={press(option.onPick)}>
      {option.label}
    </Button>
  );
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

      {live && (
        <>
          {props.suggestion ? (
            <div className="ds-review__suggestion">
              <p className="ds-review__text ds-review__text--strong">{props.suggestion.sentence}</p>
              <p className="ds-review__muted">{props.suggestion.source}</p>
              {props.suggestion.rows.length > 0 && (
                <Disclosure label={props.labels.rows}>
                  <Rows rows={props.suggestion.rows} />
                </Disclosure>
              )}
            </div>
          ) : (
            <p className="ds-review__text">{props.noSuggestion}</p>
          )}
          {props.effect && <EffectBlock effect={props.effect} />}
          {props.decisionId !== undefined && (
            <Disclosure label={t('decisions.evidence.title')}>
              <EvidenceBlocks decisionId={props.decisionId} />
            </Disclosure>
          )}
        </>
      )}

      {props.selected !== null && live && <p className="ds-review__muted">{props.options.find((o) => o.id === props.selected)?.label}</p>}

      {open && (
        <div className="ds-review__options">
          <div className="ds-review__actions">
            {suggested && (
              <Button hierarchy="cta" size={BUTTON_SIZE} data-autofocus="" onClick={press(suggested.onPick)}>
                {suggested.label}
              </Button>
            )}
            {!suggested && rest.map((option, index) => choose(option, index))}
            <Button hierarchy="link-color" size="sm" onClick={press(props.onSkip)}>
              {props.labels.skip}
            </Button>
          </div>
          {suggested && rest.length > 0 && (
            <Disclosure label={props.moreLabel}>
              <div className="ds-review__actions">{rest.map((option) => choose(option))}</div>
            </Disclosure>
          )}
          <div className="ds-review__actions">
            <Button hierarchy="link-color" size="sm" onClick={press(props.onWhy)}>
              {props.labels.why}
            </Button>
            {props.suggestion && (
              <Button hierarchy="link-color" size="sm" onClick={press(props.onWhyAnswer)}>
                {props.labels.whyAnswer}
              </Button>
            )}
          </div>
        </div>
      )}
    </article>
  );
});

/** The effect of an answer that was picked among the others, with the way to confirm it or go back. */
export const AnswerPreview = createComponentImplementation(AnswerPreviewApi, ({ props }) => {
  const live = useIsLive();
  return (
    <section className="ds-review__step">
      <p className="ds-review__text ds-review__text--strong">{props.lead}</p>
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
      <EffectBlock effect={props.effect} />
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

export const EffectCard = createComponentImplementation(EffectCardApi, ({ props }) => (
  <section className="ds-review__step" aria-label={props.title}>
    <Effect effect={props.effect} hideTitle={false} />
  </section>
));

/** An answer given, as Q14's readable row with Undo; or a question the customer was asked, waiting for the reply. */
export const AnsweredItem = createComponentImplementation(AnsweredItemApi, ({ props }) => {
  const t = useT();
  const text = useDecisionText();
  const { state } = useApp();
  const { canDecide } = usePermissions();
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
          {t('review.waiting.sent', { when: text.when(waiting.at) })} <Masked kind="email" value={waiting.to} name={t('books.partners.email.name')} />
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
export const BatchOffer = createComponentImplementation(BatchOfferApi, ({ props }) => {
  const live = useIsLive();
  return (
    <article className="ds-review__card" aria-label={props.titles.join(', ')}>
      <h3 className="ds-review__card-title">{props.titles.join(', ')}</h3>
      <p className="ds-review__text">
        {props.countLine} <strong>{props.answer}</strong>
      </p>
      <p className="ds-review__muted">{props.source}</p>
      {props.why && <p className="ds-review__muted">{props.why}</p>}
      <EffectBlock effect={props.effect} />
      {live && (
        <div className="ds-review__actions">
          <Button hierarchy="secondary" onClick={press(props.onAccept)}>
            {props.acceptLabel}
          </Button>
          <Button hierarchy="link-color" onClick={press(props.onApart)}>
            {props.apartLabel}
          </Button>
        </div>
      )}
    </article>
  );
});

/** The review's catalog: every component the agent may use, with the protocol version it was written for. */
export const reviewCatalog = new Catalog(
  CATALOG_ID,
  '1.0',
  [Stack, Text, Fold, Actions, Briefing, QuestionCard, AnswerPreview, RecordPicker, Composer, EvidenceList, EffectCard, AnsweredItem, BatchOffer],
  [],
);

export type { ReactNode };
export { APIS };
