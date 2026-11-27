import { useMemo } from 'react';
import type { DecisionGroup } from '../../domain';
import { useAppData } from '../../app/AppData';
import { hasString, roleIdToWords } from '../../app/titles';
import { useProfile, useT } from '../../profile';
import { openQuestions, titleParams, waitingOn } from './model';
import type { Decided } from './model';

/** The words of the screen that come from the books and the profile, in one place. */
export function useDecisionText() {
  const t = useT();
  const profile = useProfile();
  const { books, groups } = useAppData();

  return useMemo(() => {
    const title = (group: DecisionGroup) => t(group.titleKey, titleParams(books, group));
    const roleName = (roleId: string) => (Object.prototype.hasOwnProperty.call(profile.roles, roleId) ? t(profile.roles[roleId].nameKey) : roleIdToWords(roleId));
    /** The role that answers the questions: the first the profile lets decide. */
    const decidingRoleId = Object.keys(profile.roles).find((id) => profile.roles[id].permissions.canDecide);
    const decidingRole = decidingRoleId === undefined ? t('decisions.record.someone') : roleName(decidingRoleId).toLocaleLowerCase(profile.locale);
    const dateFormat = new Intl.DateTimeFormat(profile.locale, { dateStyle: 'medium', timeStyle: 'short' });
    const dayFormat = new Intl.DateTimeFormat(profile.locale, { dateStyle: 'medium' });

    /** The group as the review asks it (`review.question.<kind>`), for a reader who decides nothing. */
    const question = (group: DecisionGroup) => {
      const key = `review.question.${group.kind}`;
      return t(hasString(profile, key) ? key : 'review.question.generic', { ...titleParams(books, group), count: group.count });
    };

    return {
      title,
      question,
      why: (group: DecisionGroup) => t(group.whyKey, titleParams(books, group)),
      roleName,
      decidingRole,
      when: (iso: string) => dateFormat.format(new Date(iso)),
      day: (iso: string) => dayFormat.format(new Date(iso)),
      percent: (fraction: number) => new Intl.NumberFormat(profile.locale, { style: 'percent', maximumFractionDigits: 0 }).format(fraction),
      /** The engine's label of an option of a question. */
      optionLabel: (decisionId: string, optionId: string) => books.decisionById.get(decisionId)?.options.find((o) => o.id === optionId)?.label ?? optionId,
      /** The account's name with its number, where the books have it. */
      account: (id: string) => {
        const account = books.accountById.get(id);
        return account ? `${id} ${account.name}` : id;
      },
      /** The top two reasons of the group's most urgent open question, and what it waits on, each as a sentence. */
      reasons: (group: DecisionGroup, decisions: Decided) => {
        const question = openQuestions(group, decisions)[0] ?? group.questions[0];
        const lines = question.reasons.filter((r) => r.key !== 'urgency.reason.waitingOn').map((r) => t(r.key, r.params));
        const blockers = waitingOn(groups, group, decisions);
        const waiting = blockers.length > 0 ? t('urgency.reason.waitingOn', { ids: blockers.map(title).join(', ') }) : null;
        return { lines, waiting, blockers };
      },
    };
  }, [t, profile, books, groups]);
}
