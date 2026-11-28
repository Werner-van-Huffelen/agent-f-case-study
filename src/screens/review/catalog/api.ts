// The review's catalog, A2UI v1.0: what the agent may put in a message. Each entry is a schema (this file)
// and a React component built from the design system (`components.tsx`). The agent can't send anything
// that isn't here, and nothing here runs code from a message.
import { z } from 'zod';
import { CommonSchemas } from '@a2ui/web_core/v1_0';
import type { CombinedEffect } from '../../decisions/model';

export { CATALOG_ID } from '../agent/messages';

const Action = CommonSchemas.Action;

/** An amount: cents and a currency, shown with `Amount`. With a target it opens its lineage. */
const AmountShape = z.object({
  cents: z.number().int(),
  currency: z.string(),
  label: z.string(),
  target: z.object({ kind: z.string(), id: z.string() }).passthrough().optional(),
});

/** What an answer does in the books: the domain's own shape, built by the agent from the data. */
const EffectShape = z.custom<CombinedEffect>((value) => typeof value === 'object' && value !== null);

const EvidenceRowShape = z.object({ label: z.string(), text: z.string().optional(), amount: AmountShape.optional() });

const hierarchy = z.enum(['cta', 'primary', 'secondary', 'link-color']);

export const StackApi = { name: 'Stack', schema: z.object({ children: CommonSchemas.ChildList }) };

export const TextApi = {
  name: 'Text',
  schema: z.object({ text: CommonSchemas.DynamicString, variant: z.enum(['lead', 'body', 'muted']).optional() }),
};

export const FoldApi = {
  name: 'Fold',
  schema: z.object({ label: CommonSchemas.DynamicString, children: CommonSchemas.ChildList, open: z.boolean().optional() }),
};

export const ActionsApi = {
  name: 'Actions',
  schema: z.object({ actions: z.array(z.object({ label: z.string(), hierarchy, onPress: Action })) }),
};

export const BriefingApi = {
  name: 'Briefing',
  schema: z.object({
    rows: z.array(
      z.object({
        key: z.string(),
        label: z.string(),
        tone: z.enum(['error', 'warning', 'gray', 'blue']),
        questions: z.string(),
        amount: AmountShape.nullable(),
        note: z.string().nullable(),
        minutes: z.string(),
      }),
    ),
    waiting: z.string().nullable(),
    startLabel: z.string().optional(),
    onStart: Action.optional(),
    /** The card's own title and a quiet total beside it (decision 172). */
    title: z.string().optional(),
    total: z.string().optional(),
  }),
};

export const QuestionCardApi = {
  name: 'QuestionCard',
  schema: z.object({
    urgency: z.object({ key: z.string(), label: z.string(), tone: z.enum(['error', 'warning', 'gray', 'blue']) }),
    category: z.string(),
    /** The category's id, for its colour (decision 189). */
    tier: z.string().optional(),
    /** The question, asked as a plain question. */
    title: z.string(),
    position: z.string().optional(),
    /** The question the card is about, for the subject line (a payment, an invoice, a partner). */
    decisionId: z.string().optional(),
    prompt: z.string().optional(),
    batchNote: z.string().optional(),
    note: z.string().optional(),
    /** What the question still waits for: the title of each group, each a link back to it. */
    waits: z.object({ label: z.string(), links: z.array(z.object({ label: z.string(), onPress: Action })) }).optional(),
    /** What the books say about the partner or record, for the sand block. */
    details: z.array(EvidenceRowShape),
    suggestion: z.object({ sentence: z.string(), source: z.string() }).nullable(),
    noSuggestion: z.string().nullable(),
    recordsLabel: z.string(),
    onRecords: Action,
  }),
};

/** The answers above the chatbox: the suggested one first and primary, the others secondary. */
export const SuggestionsApi = {
  name: 'Suggestions',
  schema: z.object({
    label: z.string(),
    buttons: z.array(z.object({ label: z.string(), hierarchy: z.enum(['cta', 'secondary']), onPress: Action, focus: z.boolean().optional() })),
  }),
};

/** The questions under the chatbox: they change with the task. */
export const ContextQuestionsApi = {
  name: 'ContextQuestions',
  schema: z.object({ label: z.string(), questions: z.array(z.object({ label: z.string(), onPress: Action })) }),
};

/** The records a question rests on: what we found, each with its source row. */
export const RecordsApi = { name: 'Records', schema: z.object({ decisionId: z.string() }) };

export const AnswerPreviewApi = {
  name: 'AnswerPreview',
  schema: z.object({ lead: z.string(), effect: EffectShape, confirmLabel: z.string(), backLabel: z.string(), onConfirm: Action, onBack: Action }),
};

export const RecordPickerApi = {
  name: 'RecordPicker',
  schema: z.object({
    decisionId: z.string(),
    option: z.string(),
    title: z.string(),
    picked: CommonSchemas.DynamicString,
    confirmLabel: z.string(),
    backLabel: z.string(),
    onConfirm: Action,
    onBack: Action,
  }),
};

export const ComposerApi = {
  name: 'Composer',
  schema: z.object({
    kind: z.enum(['vatId', 'country', 'email']),
    decisionId: z.string(),
    option: z.string(),
    prompt: z.string(),
    effect: EffectShape.optional(),
    value: CommonSchemas.DynamicString,
    to: CommonSchemas.DynamicString,
    subject: CommonSchemas.DynamicString,
    body: CommonSchemas.DynamicString,
    confirmLabel: z.string(),
    backLabel: z.string(),
    onConfirm: Action,
    onBack: Action,
  }),
};

/** An explanation: plain paragraphs, with amounts inside the sentences. Each amount is cents and a currency, and opens its lineage. */
export const ExplanationApi = {
  name: 'Explanation',
  schema: z.object({ paragraphs: z.array(z.object({ parts: z.array(z.union([z.object({ text: z.string() }), z.object({ amount: AmountShape })])), variant: z.enum(['lead', 'body', 'muted']).optional() })) }),
};

const tone = z.enum(['error', 'warning', 'gray', 'blue', 'success', 'brand']);

/** The compact visual of a reply: a status badge, counts, small bars, a before and after, links and the source. */
export const GlanceApi = {
  name: 'Glance',
  schema: z.object({
    badge: z.object({ label: z.string(), tone }).optional(),
    counts: z.array(z.object({ label: z.string(), tone })).optional(),
    bars: z.array(z.object({ label: z.string(), text: z.string(), value: z.number(), max: z.number() })).optional(),
    pairs: z.array(z.object({ label: z.string(), before: z.string(), after: z.string() })).optional(),
    links: z.object({ label: z.string(), links: z.array(z.object({ label: z.string(), onPress: Action })) }).optional(),
    source: z.object({ text: z.string() }).optional(),
  }),
};

export const EvidenceListApi = { name: 'EvidenceList', schema: z.object({ rows: z.array(EvidenceRowShape) }) };

export const EffectCardApi = { name: 'EffectCard', schema: z.object({ title: z.string(), effect: EffectShape, compact: z.boolean().optional() }) };

export const AnsweredItemApi = {
  name: 'AnsweredItem',
  schema: z.object({ decisionIds: z.array(z.string()), onUndo: Action, onWithdraw: Action }),
};

export const BatchOfferApi = {
  name: 'BatchOffer',
  schema: z.object({
    titles: z.array(z.string()),
    count: z.number().int(),
    /** The set as a question: what we found and what to do with it (decision 186). */
    question: z.string(),
    urgency: z.object({ key: z.string(), label: z.string(), tone: z.enum(['error', 'warning', 'gray', 'blue']) }),
    category: z.string(),
    /** The category's id, for its colour (decision 189). */
    tier: z.string().optional(),
    /** How many, as a quiet tag ("18 invoices"). */
    size: z.string(),
    suggested: z.string(),
    answer: z.string(),
    effect: EffectShape,
    lead: z.boolean(),
  }),
};

/** The payments the engine couldn't place, matched side by side inside the conversation (decision 166). */
export const MatchingApi = {
  name: 'Matching',
  schema: z.object({ kind: z.enum(['receipts', 'refunds']), onDone: Action }),
};

/** The answer as a rule to remember (decision 166): the rule in words and the two ways on. */
export const LearnRuleApi = {
  name: 'LearnRule',
  schema: z.object({ title: z.string(), rule: z.string(), note: z.string(), yes: z.string(), no: z.string(), onYes: Action, onNo: Action }),
};

/** What a file from the chatbox would add (decision 177): the rows, where they go, and the ways on. */
export const UploadApi = {
  name: 'Upload',
  schema: z.object({
    title: z.string(),
    file: z.string(),
    summary: z.string(),
    demo: z.string(),
    note: z.string(),
    rows: z.array(z.object({ name: z.string(), detail: z.string() })),
    more: z.string(),
    choices: z.array(z.object({ label: z.string(), action: Action, primary: z.boolean() })),
  }),
};

/** A question put to the customer, left open while the reply is awaited (decision 195): tags, the question, what was sent, and the ways on. */
export const WaitingCardApi = {
  name: 'WaitingCard',
  schema: z.object({
    urgency: z.object({ key: z.string(), label: z.string(), tone: z.enum(['error', 'warning', 'gray', 'blue']) }),
    category: z.string(),
    tier: z.string().optional(),
    status: z.string(),
    title: z.string(),
    decisionId: z.string(),
    answerLabel: z.string(),
    withdrawLabel: z.string(),
    keepLabel: z.string(),
    onAnswer: Action,
    onWithdraw: Action,
    onKeep: Action,
  }),
};

/** Every question answered: the migration is complete (decision 206). A celebration, what was done, and the way to the hand-over. */
export const CelebrationApi = {
  name: 'Celebration',
  schema: z.object({
    eyebrow: z.string(),
    title: z.string(),
    lead: z.string(),
    stats: z.array(z.object({ value: z.string(), label: z.string() })),
    handoverLabel: z.string(),
    onHandover: Action,
  }),
};

export const APIS = [
  StackApi,
  TextApi,
  FoldApi,
  ActionsApi,
  BriefingApi,
  QuestionCardApi,
  SuggestionsApi,
  ContextQuestionsApi,
  RecordsApi,
  AnswerPreviewApi,
  RecordPickerApi,
  ComposerApi,
  EvidenceListApi,
  ExplanationApi,
  GlanceApi,
  EffectCardApi,
  AnsweredItemApi,
  BatchOfferApi,
  MatchingApi,
  LearnRuleApi,
  UploadApi,
  WaitingCardApi,
  CelebrationApi,
] as const;
