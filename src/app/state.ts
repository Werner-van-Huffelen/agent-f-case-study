import { filterFromJson } from '../domain/views';
import { LAST_STEP } from './views';
import { LANGUAGES } from '../profile/types';
import type { Language } from '../profile/types';

// The app's own state: who is looking, how far the onboarding has got, what has been decided, whether
// the guide is open and whether the books are signed off. Kept per customer in localStorage so a reload
// continues where the person stopped. Pure: the reducer takes everything it needs in the action, so
// tests can replay it and the clock is the caller's.

export interface DecisionRecord {
  /** The option id the engine offered. */
  option: string;
  /** The role that decided. */
  by: string;
  /** ISO time. */
  at: string;
  /** The group it was answered through, when one answer was applied to a group. */
  groupId?: string;
  /** What was typed for an option that needs a value (a VAT id, a country). */
  value?: string;
}

/** The customer was asked (simulated: nothing is sent); the question stays open until the reply comes. */
export interface WaitingRecord {
  by: string;
  /** ISO time the e-mail was "sent". */
  at: string;
  to: string;
  subject: string;
  body: string;
  groupId?: string;
}

export interface SignOffRecord {
  by: string;
  at: string;
}

/** A role invited to the books (read-only) with the sign-off. Simulated: nothing is sent. */
export interface InviteRecord {
  by: string;
  at: string;
  /** A note for the invited person, written with the sign-off (decision 157). */
  note?: string;
}

/** The quick check's items on the home screen (F1, step 2). */
export type QuickCheckItem = 'company' | 'people' | 'language' | 'figures';
/** A confirmed detail, or a correction: a note for the tax advisor, never a change to the data. */
export type QuickCheckAnswer = { status: 'confirmed' } | { status: 'corrected'; note: string; by: string };

/** What the connected mailbox may be read for (decision 199). */
export const MAIL_SCOPES = ['replies', 'invoices'] as const;
export type MailScope = (typeof MAIL_SCOPES)[number];
export const MAIL_PROVIDERS = ['google', 'microsoft', 'imap'] as const;
export type MailProvider = (typeof MAIL_PROVIDERS)[number];
/** The mailbox connected in the onboarding, and what Agent F may read from it. Simulated: nothing is connected in this version. */
export interface MailConnection {
  provider: MailProvider;
  scopes: MailScope[];
  by: string;
  at: string;
}

/** The company details the finance lead confirmed or changed (decision 146). The books never change with them. */
export interface CompanyDetails {
  /** The currency the person picked; the books stay in the engine's base currency. */
  currency: string;
  /** Role id to the person's name and e-mail address, starting from the profile's team. */
  people: Record<string, { name: string; email: string }>;
  /** ISO time it was saved; null until then. */
  savedAt: string | null;
}

/** An answer the person made a rule for the next imports (decision 166): what it matches and what it books. */
export interface SavedRule {
  kind: 'classification';
  /** The invoice description it matches. */
  description: string;
  /** The answer it gives (an account). */
  option: string;
  /** The answer in words, e.g. "6825 Rechts- und Beratungskosten". */
  label: string;
  by: string;
  at: string;
}

/** A record added from a file in the review's chatbox (decision 177): a customer, a supplier or an invoice. */
export interface AddedRecord {
  id: string;
  kind: 'customer' | 'supplier' | 'invoice';
  /** The name or invoice number shown in lists. */
  name: string;
  /** The file it came from. */
  file: string;
  /** Read for real from a CSV (false), or a labelled demo of reading a PDF or photo (true). */
  demo: boolean;
  /** The fields as read, by column name. */
  fields: Record<string, string>;
  by: string;
  at: string;
}

/** A view the person saved (F18): the sentence they typed and the filter it turned into, written with `filterToJson`. */
export interface SavedView {
  id: string;
  /** What the person typed. */
  label: string;
  /** The typed filter as text (`filterToJson`), so it survives a reload. */
  filter: string;
  /** ISO time. */
  at: string;
}

export interface AppState {
  version: 1;
  role: string | null;
  /** The furthest onboarding step reached, 0 to 5. */
  step: number;
  /** Steps done, in order. Step 0 is done when a role is picked. */
  completed: number[];
  /** Decision id to the answer. Undoable until sign-off. */
  decisions: Record<string, DecisionRecord>;
  /** Decision id to the e-mail the customer was asked with. These questions are still open. */
  waiting: Record<string, WaitingRecord>;
  guideOpen: boolean;
  /** The customer's own choice: the sidebar is collapsed to its icon rail. */
  sidebarCollapsed: boolean;
  signedOff: SignOffRecord | null;
  /** Role id to the invite given with the sign-off (the tax advisor, read-only). */
  invited: Record<string, InviteRecord>;
  /** The quick check's answers on the home screen. */
  quickCheck: Partial<Record<QuickCheckItem, QuickCheckAnswer>>;
  /** Saved views per role: "My views" belongs to one person, and a role stands for one in this click-dummy. */
  savedViews: Record<string, SavedView[]>;
  /** The UI language the person picked; null is the profile's own. */
  language: Language | null;
  /** The onboarding overlay has been finished or skipped (decision 146). */
  onboarded: boolean;
  /** Null until the company details are confirmed or changed. */
  company: CompanyDetails | null;
  /** Finding id to how the finance lead handled it (trust gaps, decision 157): read, with an optional note for the tax advisor. */
  findingsRead: Record<string, { at: string; note?: string }>;
  /** Rules made from answers in the review, applied from the next import on (decision 166). */
  rules: SavedRule[];
  /** Records added from files in the review's chatbox (decision 177). */
  added: AddedRecord[];
  /** The mailbox connected in the onboarding, or null (decision 199). */
  mail: MailConnection | null;
  /** The checks before handing over (decision 201): bank balance, VAT of filed months, opening balances, tax settings. */
  handoverChecks: HandoverChecks;
  /** The bank account connected for the hand-over's bank check, or null (decision 204). Simulated: nothing is connected. */
  bankConnection: BankConnection | null;
  /** How easy the migration was, 1 to 10, asked once every question is answered (decision 225). */
  ease: EaseScore | null;
}

/** The answer to "How easy was it to complete the migration?": a score from 1 (very hard) to 10 (very easy). */
export interface EaseScore {
  score: number;
  by: string;
  at: string;
}

export const BANK_METHODS = ['online', 'file', 'ebics'] as const;
export type BankMethod = (typeof BANK_METHODS)[number];
/** How the bank's statement balances are read: online banking, a statement file (camt.053, MT940), or EBICS. */
export interface BankConnection {
  method: BankMethod;
  /** Through Plaid (decision 229): the bank and the account chosen in the demo flow. */
  bank?: string;
  account?: string;
  by: string;
  at: string;
}

/** What the finance lead confirmed before handing the books over (decision 201). */
export interface HandoverChecks {
  /** The bank statement's opening and closing balance for the period the books' bank transactions cover, in cents. */
  bank?: { openingCents: number; closingCents: number; at: string };
  /** The last month already filed with the tax office (YYYY-MM), and when the VAT changes were looked at. */
  vat?: { filedThrough: string; at: string };
  /** The opening balances were confirmed against the old system's last closing. */
  opening?: { at: string };
  /** The company's tax settings the VAT return depends on. */
  tax?: TaxSettings;
}

export interface TaxSettings {
  vatId: string;
  taxNumber: string;
  filing: 'monthly' | 'quarterly';
  basis: 'invoice' | 'payment';
}

export const initialState = (): AppState => ({
  version: 1,
  role: null,
  step: 0,
  completed: [],
  decisions: {},
  waiting: {},
  guideOpen: false,
  sidebarCollapsed: false,
  signedOff: null,
  invited: {},
  quickCheck: {},
  savedViews: {},
  language: null,
  onboarded: false,
  company: null,
  findingsRead: {},
  rules: [],
  added: [],
  mail: null,
  handoverChecks: {},
  bankConnection: null,
  ease: null,
});

export type AppAction =
  | { type: 'selectRole'; role: string }
  /** Signs the person out: no role until someone signs in; the progress and the answers stay (decision 221). */
  | { type: 'signOut' }
  | { type: 'rateEase'; ease: EaseScore }
  | { type: 'reach'; step: number }
  | { type: 'completeStep'; step: number }
  | { type: 'decide'; decisionIds: string[]; option: string; at: string; groupId?: string; value?: string }
  | { type: 'ask'; decisionIds: string[]; at: string; to: string; subject: string; body: string; groupId?: string }
  | { type: 'unask'; decisionIds: string[] }
  | { type: 'undo'; decisionIds: string[] }
  | { type: 'setGuideOpen'; open: boolean }
  | { type: 'toggleSidebar' }
  | { type: 'signOff'; at: string; /** Role ids invited to the books with the sign-off. */ invite?: string[]; note?: string }
  | { type: 'answerQuickCheck'; items: QuickCheckItem[]; /** Null takes the answers back. */ answer: QuickCheckAnswer | null }
  | { type: 'saveView'; label: string; filter: string; at: string }
  | { type: 'deleteView'; id: string }
  | { type: 'setLanguage'; language: Language | null }
  | { type: 'finishOnboarding' }
  | { type: 'readFinding'; id: string; at: string; note?: string }
  | { type: 'setHandoverCheck'; checks: Partial<HandoverChecks> }
  | { type: 'connectBank'; connection: BankConnection | null }
  | { type: 'unreadFinding'; id: string }
  | { type: 'saveCompany'; company: CompanyDetails }
  | { type: 'connectMail'; mail: MailConnection | null }
  | { type: 'saveRule'; rule: SavedRule }
  | { type: 'removeRule'; description: string }
  | { type: 'addRecords'; records: AddedRecord[] }
  | { type: 'removeAdded'; id: string }
  | { type: 'reset' };

const validStep = (step: number): boolean => Number.isInteger(step) && step >= 0 && step <= LAST_STEP;

export function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'setLanguage':
      return { ...state, language: action.language };
    case 'rateEase':
      return { ...state, ease: action.ease };
    case 'connectBank':
      return state.signedOff ? state : { ...state, bankConnection: action.connection };
    case 'setHandoverCheck':
      return state.signedOff ? state : { ...state, handoverChecks: { ...state.handoverChecks, ...action.checks } };
    case 'readFinding':
      return { ...state, findingsRead: { ...state.findingsRead, [action.id]: { at: action.at, ...(action.note ? { note: action.note } : {}) } } };
    case 'unreadFinding': {
      const findingsRead = { ...state.findingsRead };
      delete findingsRead[action.id];
      return { ...state, findingsRead };
    }
    case 'finishOnboarding':
      return state.onboarded ? state : { ...state, onboarded: true };
    case 'saveCompany':
      return { ...state, company: action.company };
    case 'connectMail':
      return { ...state, mail: action.mail };
    case 'addRecords':
      return { ...state, added: [...state.added, ...action.records] };
    case 'removeAdded':
      return { ...state, added: state.added.filter((r) => r.id !== action.id) };
    case 'removeRule':
      return { ...state, rules: state.rules.filter((r) => r.description !== action.description) };
    case 'saveRule':
      // One rule per description: a new answer replaces the old one.
      return { ...state, rules: [...state.rules.filter((r) => r.description !== action.rule.description), action.rule] };

    case 'selectRole':
      return state.role === action.role ? state : { ...state, role: action.role };

    case 'signOut':
      return state.role === null ? state : { ...state, role: null };

    case 'reach':
      return validStep(action.step) && action.step > state.step ? { ...state, step: action.step } : state;

    case 'completeStep': {
      if (!validStep(action.step)) return state;
      const first = !state.completed.includes(action.step);
      return {
        ...state,
        step: Math.max(state.step, action.step),
        completed: first ? [...state.completed, action.step].sort((a, b) => a - b) : state.completed,
        // Search and filter no longer opens by itself after the arrival (decision 224): it stays as the person left it.
      };
    }

    case 'decide': {
      // Nothing changes after sign-off, and nobody decides without a role.
      if (state.signedOff || state.role === null || action.decisionIds.length === 0) return state;
      const decisions = { ...state.decisions };
      const waiting = { ...state.waiting };
      for (const id of action.decisionIds) {
        decisions[id] = {
          option: action.option,
          by: state.role,
          at: action.at,
          ...(action.groupId ? { groupId: action.groupId } : {}),
          ...(action.value !== undefined ? { value: action.value } : {}),
        };
        delete waiting[id];
      }
      return { ...state, decisions, waiting };
    }

    case 'ask': {
      if (state.signedOff || state.role === null || action.decisionIds.length === 0) return state;
      const waiting = { ...state.waiting };
      for (const id of action.decisionIds) {
        waiting[id] = { by: state.role, at: action.at, to: action.to, subject: action.subject, body: action.body, ...(action.groupId ? { groupId: action.groupId } : {}) };
      }
      return { ...state, waiting };
    }

    case 'unask': {
      if (state.signedOff || !action.decisionIds.some((id) => id in state.waiting)) return state;
      const waiting = { ...state.waiting };
      for (const id of action.decisionIds) delete waiting[id];
      return { ...state, waiting };
    }

    case 'undo': {
      if (state.signedOff) return state;
      const decisions = { ...state.decisions };
      let changed = false;
      for (const id of action.decisionIds) {
        if (id in decisions) {
          delete decisions[id];
          changed = true;
        }
      }
      return changed ? { ...state, decisions } : state;
    }

    case 'setGuideOpen':
      return state.guideOpen === action.open ? state : { ...state, guideOpen: action.open };

    case 'toggleSidebar':
      return { ...state, sidebarCollapsed: !state.sidebarCollapsed };

    case 'signOff': {
      if (state.signedOff || state.role === null) return state;
      const invited: Record<string, InviteRecord> = {};
      for (const role of action.invite ?? []) invited[role] = { by: state.role, at: action.at, ...(action.note ? { note: action.note } : {}) };
      return { ...state, signedOff: { by: state.role, at: action.at }, invited };
    }

    case 'answerQuickCheck': {
      const quickCheck = { ...state.quickCheck };
      for (const item of action.items) {
        if (action.answer) quickCheck[item] = action.answer;
        else delete quickCheck[item];
      }
      return { ...state, quickCheck };
    }

    case 'saveView': {
      if (state.role === null || action.label.trim() === '') return state;
      const mine = state.savedViews[state.role] ?? [];
      // The same filter saved twice is one view.
      if (mine.some((view) => view.filter === action.filter)) return state;
      const next = mine.reduce((highest, view) => Math.max(highest, Number(view.id.replace(/^v/, '')) || 0), 0) + 1;
      return { ...state, savedViews: { ...state.savedViews, [state.role]: [...mine, { id: `v${next}`, label: action.label.trim(), filter: action.filter, at: action.at }] } };
    }

    case 'deleteView': {
      if (state.role === null) return state;
      const mine = state.savedViews[state.role] ?? [];
      if (!mine.some((view) => view.id === action.id)) return state;
      return { ...state, savedViews: { ...state.savedViews, [state.role]: mine.filter((view) => view.id !== action.id) } };
    }

    case 'reset':
      return initialState();
  }
}

// ---- persistence -----------------------------------------------------------------------------------

/** The part of `Storage` the app uses, so tests can pass a fake. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const storageKey = (customerId: string): string => `migration-experience:v1:${customerId}`;

/** The browser's localStorage, or null when it isn't there or isn't allowed (private windows, blocked storage). */
export function browserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Whether a saved filter can still be read; a damaged one is dropped rather than failing the whole load. */
function readable(filter: string): boolean {
  try {
    filterFromJson(filter);
    return true;
  } catch {
    return false;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What was saved, checked field by field; anything unusable falls back to the starting state. Never throws. */
export function loadState(storage: StorageLike | null, customerId: string): AppState {
  const fresh = initialState();
  if (!storage) return fresh;
  try {
    const raw = storage.getItem(storageKey(customerId));
    if (!raw) return fresh;
    const saved: unknown = JSON.parse(raw);
    if (!isRecord(saved) || saved.version !== 1) return fresh;

    const decisions: Record<string, DecisionRecord> = {};
    if (isRecord(saved.decisions)) {
      for (const [id, record] of Object.entries(saved.decisions)) {
        if (isRecord(record) && typeof record.option === 'string' && typeof record.by === 'string' && typeof record.at === 'string') {
          decisions[id] = {
            option: record.option,
            by: record.by,
            at: record.at,
            ...(typeof record.groupId === 'string' ? { groupId: record.groupId } : {}),
            ...(typeof record.value === 'string' ? { value: record.value } : {}),
          };
        }
      }
    }
    const waiting: Record<string, WaitingRecord> = {};
    if (isRecord(saved.waiting)) {
      for (const [id, record] of Object.entries(saved.waiting)) {
        if (isRecord(record) && ['by', 'at', 'to', 'subject', 'body'].every((k) => typeof record[k] === 'string')) {
          waiting[id] = {
            by: record.by as string,
            at: record.at as string,
            to: record.to as string,
            subject: record.subject as string,
            body: record.body as string,
            ...(typeof record.groupId === 'string' ? { groupId: record.groupId } : {}),
          };
        }
      }
    }
    const completed = Array.isArray(saved.completed)
      ? [...new Set(saved.completed.filter((s): s is number => typeof s === 'number' && validStep(s)))].sort((a, b) => a - b)
      : [];
    const signedOff =
      isRecord(saved.signedOff) && typeof saved.signedOff.by === 'string' && typeof saved.signedOff.at === 'string'
        ? { by: saved.signedOff.by, at: saved.signedOff.at }
        : null;
    const invited: Record<string, InviteRecord> = {};
    if (isRecord(saved.invited)) {
      for (const [role, record] of Object.entries(saved.invited)) {
        if (isRecord(record) && typeof record.by === 'string' && typeof record.at === 'string') invited[role] = { by: record.by, at: record.at, ...(typeof record.note === 'string' && record.note !== '' ? { note: record.note } : {}) };
      }
    }
    const quickCheck: AppState['quickCheck'] = {};
    if (isRecord(saved.quickCheck)) {
      for (const item of ['company', 'people', 'language', 'figures'] as const) {
        const answer = saved.quickCheck[item];
        if (!isRecord(answer)) continue;
        if (answer.status === 'confirmed') quickCheck[item] = { status: 'confirmed' };
        else if (answer.status === 'corrected' && typeof answer.note === 'string' && typeof answer.by === 'string') quickCheck[item] = { status: 'corrected', note: answer.note, by: answer.by };
      }
    }
    const savedViews: AppState['savedViews'] = {};
    if (isRecord(saved.savedViews)) {
      for (const [role, list] of Object.entries(saved.savedViews)) {
        if (!Array.isArray(list)) continue;
        const kept = list.filter(
          (view): view is SavedView => isRecord(view) && ['id', 'label', 'filter', 'at'].every((k) => typeof view[k] === 'string') && readable(view.filter as string),
        );
        if (kept.length > 0) savedViews[role] = kept.map(({ id, label, filter, at }) => ({ id, label, filter, at }));
      }
    }
    return {
      version: 1,
      role: typeof saved.role === 'string' ? saved.role : null,
      step: typeof saved.step === 'number' && validStep(saved.step) ? saved.step : 0,
      completed,
      decisions,
      waiting,
      guideOpen: saved.guideOpen === true,
      sidebarCollapsed: saved.sidebarCollapsed === true,
      signedOff,
      invited,
      quickCheck,
      savedViews,
      language: LANGUAGES.includes(saved.language as Language) ? (saved.language as Language) : null,
      onboarded: saved.onboarded === true,
      company: readCompany(saved.company),
      added: Array.isArray(saved.added)
        ? saved.added.filter((r): r is AddedRecord => isRecord(r) && ['id', 'kind', 'name', 'file', 'by', 'at'].every((k) => typeof r[k] === 'string') && typeof r.demo === 'boolean' && isRecord(r.fields))
        : [],
      rules: Array.isArray(saved.rules)
        ? saved.rules.filter((r): r is SavedRule => isRecord(r) && r.kind === 'classification' && ['description', 'option', 'label', 'by', 'at'].every((k) => typeof r[k] === 'string'))
        : [],
      findingsRead: readFindingsRead(saved.findingsRead),
      mail: readMail(saved.mail),
      handoverChecks: readHandoverChecks(saved.handoverChecks),
      bankConnection:
        isRecord(saved.bankConnection) && (BANK_METHODS as readonly string[]).includes(saved.bankConnection.method as string) && typeof saved.bankConnection.by === 'string' && typeof saved.bankConnection.at === 'string'
          ? {
              method: saved.bankConnection.method as BankMethod,
              ...(typeof saved.bankConnection.bank === 'string' ? { bank: saved.bankConnection.bank } : {}),
              ...(typeof saved.bankConnection.account === 'string' ? { account: saved.bankConnection.account } : {}),
              by: saved.bankConnection.by,
              at: saved.bankConnection.at,
            }
          : null,
      ease:
        isRecord(saved.ease) && typeof saved.ease.score === 'number' && Number.isInteger(saved.ease.score) && saved.ease.score >= 1 && saved.ease.score <= 10 && typeof saved.ease.by === 'string' && typeof saved.ease.at === 'string'
          ? { score: saved.ease.score, by: saved.ease.by, at: saved.ease.at }
          : null,
    };
  } catch {
    return fresh;
  }
}

function readHandoverChecks(value: unknown): HandoverChecks {
  if (!isRecord(value)) return {};
  const out: HandoverChecks = {};
  const { bank, vat, opening, tax } = value;
  if (isRecord(bank) && Number.isInteger(bank.openingCents) && Number.isInteger(bank.closingCents) && typeof bank.at === 'string') out.bank = { openingCents: bank.openingCents as number, closingCents: bank.closingCents as number, at: bank.at };
  if (isRecord(vat) && typeof vat.filedThrough === 'string' && /^\d{4}-\d{2}$/.test(vat.filedThrough) && typeof vat.at === 'string') out.vat = { filedThrough: vat.filedThrough, at: vat.at };
  if (isRecord(opening) && typeof opening.at === 'string') out.opening = { at: opening.at };
  if (isRecord(tax) && typeof tax.vatId === 'string' && typeof tax.taxNumber === 'string' && (tax.filing === 'monthly' || tax.filing === 'quarterly') && (tax.basis === 'invoice' || tax.basis === 'payment')) {
    out.tax = { vatId: tax.vatId, taxNumber: tax.taxNumber, filing: tax.filing, basis: tax.basis };
  }
  return out;
}

function readFindingsRead(value: unknown): AppState['findingsRead'] {
  const out: AppState['findingsRead'] = {};
  if (!isRecord(value)) return out;
  for (const [id, entry] of Object.entries(value)) {
    if (isRecord(entry) && typeof entry.at === 'string') out[id] = { at: entry.at, ...(typeof entry.note === 'string' && entry.note !== '' ? { note: entry.note } : {}) };
  }
  return out;
}

function readMail(value: unknown): MailConnection | null {
  if (!isRecord(value) || !MAIL_PROVIDERS.includes(value.provider as MailProvider) || typeof value.by !== 'string' || typeof value.at !== 'string' || !Array.isArray(value.scopes)) return null;
  return { provider: value.provider as MailProvider, scopes: value.scopes.filter((s): s is MailScope => MAIL_SCOPES.includes(s as MailScope)), by: value.by, at: value.at };
}

function readCompany(value: unknown): CompanyDetails | null {
  if (!isRecord(value) || typeof value.currency !== 'string' || !isRecord(value.people)) return null;
  const people: CompanyDetails['people'] = {};
  for (const [role, person] of Object.entries(value.people)) {
    if (isRecord(person) && typeof person.name === 'string' && typeof person.email === 'string') people[role] = { name: person.name, email: person.email };
  }
  return { currency: value.currency, people, savedAt: typeof value.savedAt === 'string' ? value.savedAt : null };
}

/** Saves the state; a full or blocked storage is ignored (the walkthrough still works, it just won't resume). */
export function saveState(storage: StorageLike | null, customerId: string, state: AppState): void {
  if (!storage) return;
  try {
    storage.setItem(storageKey(customerId), JSON.stringify(state));
  } catch {
    // Not saving is better than failing.
  }
}

export function clearState(storage: StorageLike | null, customerId: string): void {
  if (!storage) return;
  try {
    storage.removeItem(storageKey(customerId));
  } catch {
    // Nothing to do.
  }
}
