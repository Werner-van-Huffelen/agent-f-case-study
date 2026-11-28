// The guide's script (F9, decision #11): `nextTurn(state)` returns the next message and its options.
export { nextTurn, focusGroup, guideOptions, openGroups, openQuestionCount, OPEN_RECEIVABLES_TARGET, groupParams, accountTarget, invoiceTarget } from './script';
export { acknowledge, answerChanged, answerWhy, classifyQuestion, fallbackTurn, lookupTurn } from './answers';
export { suggestAnswer, SUGGESTION_STRING_KEYS } from './suggest';
export type { EvidenceRef, Suggestion, SuggestionKind } from './suggest';
export type { GuideIntent } from './answers';
export { optionInput, checkVatId, checkCountry, vatIdFlagReason, normalizeVatId, maskDetail, mailInvoices, replyBy } from './input';
export type { OptionInput, VatIdCheck, VatIdProblem, MaskKind } from './input';
export { GUIDE_STRING_KEYS } from './keys';
export type {
  GuideAction,
  GuideAmount,
  GuideDecision,
  GuideInput,
  GuideKeywords,
  GuideLine,
  GuideLineageTarget,
  GuideOption,
  GuideParam,
  GuideParams,
  GuideText,
  GuideTurn,
  GuideTurnKind,
  GuideView,
} from './types';
export { candidateRecords, likelyPartners, looseName, recordKindFor, senderMatch } from './candidates';
export type { SenderMatch } from './candidates';
export type { Candidate, CandidateFit } from './candidates';
