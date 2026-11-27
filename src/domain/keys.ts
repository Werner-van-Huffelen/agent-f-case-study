// Every string key the domain can emit, so a customer profile can be tested against them: a key the
// domain emits that the profile doesn't have would show as a missing string on screen.
import { EFFECT_SUMMARY_KEYS, EFFECT_UNKNOWN_KEYS } from './effect';
import { FINDING_AMOUNT_KEYS, FINDING_KINDS } from './findings';
import { groupStringKeys, MONEY_REASON_KEYS } from './grouping';
import { GUIDE_STRING_KEYS } from './guide/keys';
import { DEFAULT_PRIORITY_RULES, type PriorityRules } from './priority';
import { URGENCY_KEYS } from './urgency';
import { VIEW_STRING_KEYS } from './views/describe';

/**
 * Every string key `groupDecisions`, `scoreQuestions`, `decisionEffect`, `findWhileChecking` and the guide's script can emit, sorted and
 * without duplicates. The group keys depend on the rules (a type the rules list gets its own kind);
 * everything else is fixed. Keys never include the tier, so they hold for any rules.
 */
export function emittedStringKeys(rules: PriorityRules = DEFAULT_PRIORITY_RULES): string[] {
  const keys = [
    ...groupStringKeys(rules),
    ...MONEY_REASON_KEYS,
    ...URGENCY_KEYS,
    ...EFFECT_SUMMARY_KEYS,
    ...EFFECT_UNKNOWN_KEYS,
    ...FINDING_KINDS.flatMap((kind) => [`finding.${kind}.title`, `finding.${kind}.why`]),
    ...FINDING_AMOUNT_KEYS,
    ...GUIDE_STRING_KEYS,
    ...VIEW_STRING_KEYS,
  ];
  return [...new Set(keys)].sort();
}
