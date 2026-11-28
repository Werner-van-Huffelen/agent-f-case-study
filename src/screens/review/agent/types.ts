// The review's scripted agent (Q15, decision #116). It is a set of pure functions: from the app's state
// and the books it works out what to say next and sends it as A2UI v1.0 messages (createSurface,
// updateComponents, updateDataModel). It is not a model, and it never writes a figure as text: money
// travels as cents and a currency, and the catalog shows it through `Amount`.
import type { DecisionRecord, WaitingRecord } from '../../../app/state';
import type { Books, DecisionGroup, PriorityRules } from '../../../domain';
import type { Translator } from '../../../profile';

// ---- A2UI v1.0 messages, as far as the agent sends them -------------------------------------------

export interface A2uiComponent {
  id: string;
  component: string;
  [property: string]: unknown;
}

export type A2uiMessage =
  | { version: '1.0'; createSurface: { surfaceId: string; catalogId: string } }
  | { version: '1.0'; updateComponents: { surfaceId: string; components: A2uiComponent[] } }
  | { version: '1.0'; updateDataModel: { surfaceId: string; path?: string; value: unknown } }
  | { version: '1.0'; deleteSurface: { surfaceId: string } };

/** What a button does in a message: an event the renderer sends back to the agent. */
export interface A2uiEventAction {
  event: { name: string; context?: Record<string, unknown> };
}

/** What the renderer sends back when a button is pressed (the `action` message, as far as the agent reads it). */
export interface AgentAction {
  name: string;
  surfaceId: string;
  sourceComponentId?: string;
  context: Record<string, unknown>;
}

/** A piece of a sentence in an explanation: words, or an amount that the catalog shows with `Amount`. */
export type ExplanationPart = { text: string } | { amount: { cents: number; currency: string; label: string; target?: { kind: string; id: string; [key: string]: unknown } } };

/** One paragraph of an explanation: plain sentences, with amounts inside them. */
export interface ExplanationParagraph {
  parts: ExplanationPart[];
  /** How it is set: a lead line, plain text, or smaller muted detail. */
  variant?: 'lead' | 'body' | 'muted';
}

/** The compact visual of a reply (decisions #133, #134): bars, a before/after pair, badges, links and the source. */
export interface GlanceSpec {
  badge?: { label: string; tone: 'error' | 'warning' | 'gray' | 'success' | 'brand' };
  counts?: { label: string; tone: 'error' | 'warning' | 'gray' | 'success' | 'brand' }[];
  bars?: { label: string; text: string; value: number; max: number }[];
  pairs?: { label: string; before: string; after: string }[];
  links?: { label: string; links: { label: string; onPress: A2uiEventAction }[] };
  source?: { text: string };
}

/** A reply that explains: the short answer, the visual, and the full explanation one level down in a fold. */
export interface Explained {
  short: ExplanationParagraph[];
  glance?: GlanceSpec;
  /** The full explanation, closed by default, with a short label. */
  more: ExplanationParagraph[];
  moreLabel: string;
}

// ---- what the agent reads ---------------------------------------------------------------------------

export interface AgentContext {
  books: Books;
  /** The open questions in groups, in the order the rules give (`useAppData().groups`). */
  groups: DecisionGroup[];
  rules: PriorityRules;
  decisions: Readonly<Record<string, DecisionRecord>>;
  /** Questions the customer was asked about by e-mail: still open, waiting for a reply. */
  waiting: Readonly<Record<string, WaitingRecord>>;
  canDecide: boolean;
  signedOff: boolean;
  /** Whether the role may see e-mail addresses (the e-mail's "To" is only filled in for a role that may). */
  canSeeContactDetails: boolean;
  /** The company's name, for the e-mail to the customer. */
  company: string;
  locale: string;
  /** Month and country names follow the language, not the number locale. */
  wordsLocale?: string;
  now: Date;
  /** The profile's words: every sentence the agent says is a string key. */
  say: Translator['t'];
  /** Rules saved from earlier answers (decision 166), so a similar question can say so after a reload. */
  /** Replies are read from the connected mailbox (decision 199). */
  mailReplies?: boolean;
  savedRules?: { description: string; label: string }[];
}

/** What the agent remembers between turns. It lives in the thread, is not saved, and is worked out again from the app's state after a reload. */
export interface Memory {
  /** Questions left for later. */
  skipped: string[];
  /** Groups the person wants to go through one by one. */
  apart: string[];
  /** Groups whose one-go offer was passed over. */
  declined: string[];
  /** A group the thread was asked to start at (a deep link): its questions come first. */
  focusGroupId: string | null;
  /** Counts the surfaces, so every turn has its own id. */
  turn: number;
  /** The question being asked now. */
  live: LiveQuestion | null;
  /** The one-go offers on the table. */
  offers: Offer[];
  /** The surface the offers are on. */
  offersSurface: string | null;
  /** What the thread is about now, so the chips under the chatbox fit the task. */
  phase: 'briefing' | 'ask' | 'offers' | 'matching' | 'learn' | 'upload' | 'end';
  /** The kind being matched side by side in the conversation, while a matching card is live (decision 166). */
  matching: 'receipts' | 'refunds' | null;
  /** A one-go answer that could become a rule, while the question is on the table. */
  learning: { groupId: string; option: string; description: string; account: string } | null;
  /** A file read in the chatbox, while its card waits for an answer (decision 177). */
  upload: PendingUpload | null;
  /** The rules made in this conversation, so a similar question can say so. */
  rules: { groupId: string; description: string; account: string }[];
  /** The last reply to a question about the task, and the surface it is on: asked again straight away, it isn't said twice. */
  told: { key: string; surfaceId: string } | null;
}

/** A file read in the chatbox: the new rows it would add, and what it holds (decision 177). */
export interface PendingUpload {
  file: string;
  /** Not read for real: the reader for PDFs and photos isn't in this version, so the fields are an example. */
  demo: boolean;
  /** Customers, suppliers or invoices; null when a list of partners doesn't say which. */
  kind: 'customer' | 'supplier' | 'invoice' | null;
  rows: { name: string; fields: Record<string, string> }[];
  /** Rows already in the books, left out. */
  known: number;
  /** Where the conversation was, to go back there once the card is answered. */
  resume: { phase: Memory['phase']; live: LiveQuestion | null; surface: string | null };
}

export interface LiveQuestion {
  /** The surface with the controls that are live: the question's card, or the step after an answer was picked. */
  surfaceId: string;
  /** The question's card, which stays in the thread. */
  card: string;
  groupId: string;
  decisionIds: string[];
  /** Whether the card answers a whole group at once. */
  batch: boolean;
  /** Where it stands in a group walked one by one. */
  position: { n: number; total: number } | null;
  stage: 'card' | 'preview' | 'typing' | 'composer';
  /** The option picked on the way to a confirm. */
  option: string | null;
  /** The value typed for it (a country code, a VAT id, a record), once it was given. */
  value: string | null;
}

/** A one-go answer: every open question of these groups has the same suggested answer from the data. */
export interface Offer {
  id: string;
  groupIds: string[];
  decisionIds: string[];
  option: string;
}

export const emptyMemory = (focusGroupId: string | null = null): Memory => ({
  skipped: [],
  apart: [],
  declined: [],
  focusGroupId,
  turn: 0,
  live: null,
  offers: [],
  offersSurface: null,
  phase: 'briefing',
  told: null,
  matching: null,
  learning: null,
  rules: [],
  upload: null,
});

// ---- what the agent returns -------------------------------------------------------------------------

/** What an action means for the app's own state: the thread's controller carries it out. */
export type AppCommand =
  | { type: 'decide'; decisionIds: string[]; option: string; groupId: string; value?: string }
  | { type: 'undo'; decisionIds: string[] }
  | { type: 'askCustomer'; decisionIds: string[]; groupId: string; draft: { to: string; subject: string; body: string } }
  | { type: 'withdrawAsk'; decisionIds: string[] }
  /** The last question is answered: on to the hand-over. */
  | { type: 'handover' }
  /** Show where a record came from, in the panel beside the conversation (decision 166). */
  | { type: 'openRecord'; target: RecordTargetRef }
  /** Remember an answer as a rule for the next imports (decision 166). */
  | { type: 'saveRule'; rule: { kind: 'classification'; description: string; option: string; label: string } }
  /** Add the records read from a file to the books' lists (decision 177). */
  | { type: 'addRecords'; records: { kind: 'customer' | 'supplier' | 'invoice'; name: string; file: string; demo: boolean; fields: Record<string, string> }[] };

/** A record the lineage panel can open: a payment, an invoice or a partner. */
export type RecordTargetRef =
  | { kind: 'transaction' | 'invoice'; id: string }
  | { kind: 'partner'; id: string }
  /** Every record a question that answers several at once is about, as one list (decision 188). */
  | { kind: 'selection'; id: string; title: string; screen: 'records'; filter: { invoiceIds?: string[]; transactionIds?: string[] } };

/** What a value typed in the chatbox can be: the answer to the question at hand. */
export type TypingKind = 'country' | 'vatId' | 'invoice' | 'credit_note';

/** What the chatbox says and does for the question at hand. */
export interface ComposerSpec {
  placeholder: string;
  /** The value the chatbox waits for (it suggests as you type), or null when it takes an answer or a question. */
  typing: TypingKind | null;
}

/** One suggestion under the chatbox. An amount is shown by the thread's `Amount`, never written out. */
export interface Completion {
  value: string;
  label: string;
  detail?: string;
  amount?: { cents: number; currency: string; label: string };
}

export interface Reply {
  messages: A2uiMessage[];
  memory: Memory;
  /** The surface that is the thread's focus now (where the next action is); null when nothing is asked. */
  live: string | null;
  /** Where the cursor goes: the turn's own control, the suggested answer above the chatbox, or the chatbox. */
  focus: 'turn' | 'dock' | 'composer' | null;
  composer: ComposerSpec;
  /** The surfaces this reply added, in order. */
  added: string[];
  /** An earlier surface the thread scrolls back to: the reply that already said it. */
  scrollTo: string | null;
  /** The group the address should name, so a reload starts there; null for the briefing. */
  address: { groupId: string | null } | null;
}
