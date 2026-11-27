// The guide's script (F9, decision #11): from the app's state to the next message and its options.
// No text here: every message is a string key with params, every number a value the screen shows
// through `Amount`. A model can replace `nextTurn` later and return the same shapes.
import type { DecisionGroup } from '../grouping';
import type { Finding } from '../findings';
import type { Books } from '../books';
import type { LineageTarget } from '../lineage';

/** A value in a message: a plain value, or another message (a group's title inside a sentence). */
export type GuideParam = string | number | GuideText;
export type GuideParams = Record<string, GuideParam>;

/** A sentence as a string key with its values; the screen turns it into words with `t()`. */
export interface GuideText {
  key: string;
  params?: GuideParams;
}

/** A line of a message: a sentence, or words from the data itself (the engine's own note), shown as they are. */
export type GuideLine = GuideText | { raw: string };

/** What a lineage panel opens on: the same type the navigator uses. */
export type GuideLineageTarget = LineageTarget;

/** The screens the guide can take a person to. */
export type GuideView = 'arrival' | 'home' | 'decisions' | 'books' | 'handover';

/** What choosing an option does. Everything but `go`, `lineage`, `decide` and `undo` only changes the conversation. */
export type GuideAction =
  | { type: 'go'; view: GuideView; groupId?: string }
  | { type: 'lineage'; target: GuideLineageTarget }
  /** Pick an answer: the guide shows its effect first and asks to confirm. */
  | { type: 'choose'; groupId: string; option: string; value?: string }
  /** The same store action the screens use. */
  | { type: 'decide'; groupId: string; decisionIds: string[]; option: string; value?: string }
  | { type: 'undo'; decisionIds: string[] }
  /** Go back from the effect to the options. */
  | { type: 'cancel' }
  /** The answer needs a typed value or a message: go to the group and open the composer there. */
  | { type: 'compose'; groupId: string; option: string }
  /** An outside lookup (a VAT id on the company's website or in VIES): designed, not run. The guide says so. */
  | { type: 'lookup'; groupId: string }
  /** Leave a group for later. */
  | { type: 'skip'; groupId: string }
  /** Bring the groups left for later back. */
  | { type: 'resume' }
  | { type: 'why'; groupId?: string }
  | { type: 'changed' };

export interface GuideOption {
  id: string;
  label: GuideText | { raw: string };
  action: GuideAction;
  emphasis: 'primary' | 'secondary' | 'link';
  /** The engine's suggestion for this group. */
  suggested?: boolean;
}

/** A figure in a message, always shown as an `Amount`. `cents` is null when it is unknown; then `unknownKey` says why. */
export interface GuideAmount {
  id: string;
  label: GuideText;
  cents: number | null;
  currency: string;
  state: 'final' | 'provisional' | 'unknown';
  /** Why it is unknown or provisional, a string key. */
  stateKey: string | null;
  /** Where it opens; null where the domain has no lineage for it (then it is shown but doesn't open). */
  target: GuideLineageTarget | null;
}

export type GuideTurnKind =
  | 'arrival'
  | 'happened'
  | 'group'
  | 'confirm'
  | 'trace'
  | 'handover'
  | 'done'
  | 'signedOff'
  | 'answer'
  | 'ack';

export interface GuideTurn {
  /** Stable for the same situation, so a screen can tell a new turn from the same one again. */
  id: string;
  kind: GuideTurnKind;
  /** The group the turn is about, if any. */
  groupId: string | null;
  /** The first sentence. */
  lead: GuideText;
  lines: GuideLine[];
  /** Small labels above the message: how urgent, how many. */
  tags: GuideText[];
  amounts: GuideAmount[];
  options: GuideOption[];
}

/** An answer already given, as the guide needs to know it. */
export interface GuideDecision {
  option: string;
  by: string;
  at: string;
  groupId?: string;
}

/** Everything the script reads. The app store, the books and what the domain derived from them. */
export interface GuideInput {
  books: Books;
  /** The open questions in groups, in order (`groupDecisions`). */
  groups: DecisionGroup[];
  findings: Finding[];
  /** The furthest onboarding step reached, and the steps done. */
  step: number;
  completed: readonly number[];
  /** Decision id to the answer given. */
  decisions: Readonly<Record<string, GuideDecision>>;
  signedOff: boolean;
  /** Whether the role may answer questions. */
  canDecide: boolean;
  /** The onboarding steps this role has (`stepsFor`). */
  steps: readonly number[];
  /** The screens this role may open. */
  canOpen: readonly GuideView[];
  /** Groups the person left for later. */
  skipped: readonly string[];
  /** An answer picked and waiting to be confirmed. */
  pending: { groupId: string; option: string; value?: string } | null;
}

/** The words that tell a free-text question's meaning, in the customer's language (`guide.keywords.*`). */
export interface GuideKeywords {
  why: readonly string[];
  changed: readonly string[];
}
