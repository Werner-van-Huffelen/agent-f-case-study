import type { ReactNode } from 'react';
import { Amount, Badge, Disclosure, Tag } from '../../components';
import type { BadgeColor } from '../../components';
import type { DecisionGroup } from '../../domain';
import { useProfile, useT } from '../../profile';
import { riskOf, scoreOf } from './focus';
import type { Section } from './focus';
import { LABEL_COLOR, waitingOn } from './model';
import type { Decided } from './model';
import { useDecisionText } from './text';
import { useAppData } from '../../app/AppData';

/** The urgency sections in words and colour: Do now, Next and Can wait. */
export const SECTION_COLOR: Record<Section, BadgeColor> = LABEL_COLOR;

interface RowProps {
  group: DecisionGroup;
  decisions: Decided;
  onOpen: (groupId: string) => void;
  /** The badge at the end of the row. */
  badge: ReactNode;
  /** Replaces the money and the score: what was decided, by whom (the record). */
  detail?: ReactNode;
  /** Whether to show the "waits on" line (open groups). */
  showWaiting?: boolean;
}

/**
 * One group as one line: its title, category, the money at risk, a score bar and the badges. The title
 * gives way (it is cut with an ellipsis); the badges never are: when the line is narrow, the details wrap
 * under the title.
 */
export function PriorityRow({ group, decisions, onOpen, badge, detail, showWaiting = true }: RowProps) {
  const t = useT();
  const { locale } = useProfile();
  const text = useDecisionText();
  const { groups } = useAppData();
  const title = text.title(group);
  const waiting = showWaiting ? waitingOn(groups, group, decisions) : [];
  const risk = riskOf(group, decisions);
  const score = scoreOf(group);

  const money =
    risk.kind === 'amount' ? (
      <Amount cents={risk.amount.cents} currency={risk.amount.currency} locale={locale} align="end" label={t('decisions.row.atRisk')} />
    ) : (
      <span className="ds-decisions__row-note">{t(riskNoteKey(risk.reason))}</span>
    );

  return (
    <li className="ds-decisions__item">
      <button type="button" className="ds-decisions__row" onClick={() => onOpen(group.id)}>
        <span className="ds-decisions__row-main">
          <span className="ds-decisions__row-title" title={title}>
            {title}
          </span>
          {waiting.length > 0 && <span className="ds-decisions__row-waits">{t('decisions.row.waits', { titles: waiting.map(text.title).join(', ') })}</span>}
        </span>
        <span className="ds-decisions__row-meta">
          <Tag size="sm">{t(`shell.tier.${group.tier}`)}</Tag>
          {detail ?? (
            <>
              <span className="ds-decisions__row-risk">{money}</span>
              <progress className="ds-decisions__score" max={100} value={score} aria-label={t('decisions.row.score', { score })} />
            </>
          )}
          {badge}
        </span>
      </button>
    </li>
  );
}

const NOTE_KEYS: Record<string, string> = {
  'urgency.moneyAtRisk.none.masterDataOnly': 'decisions.row.masterData',
  'urgency.moneyAtRisk.none.vatCharged': 'decisions.row.noTax',
};
const riskNoteKey = (reason: string | null): string => (reason !== null && NOTE_KEYS[reason]) || 'decisions.row.noAmount';

interface SectionProps {
  title: string;
  color: BadgeColor;
  groups: DecisionGroup[];
  decisions: Decided;
  onOpen: (groupId: string) => void;
  badge: (group: DecisionGroup) => ReactNode;
  detail?: (group: DecisionGroup) => ReactNode;
  showWaiting?: boolean;
  /** Collapsed behind a toggle (Done). */
  collapsed?: boolean;
}

/** A section of the list: its title with a count, then its rows. */
export function PrioritySection({ title, color, groups, decisions, onOpen, badge, detail, showWaiting, collapsed = false }: SectionProps) {
  if (groups.length === 0) return null;
  const list = (
    <ul className="ds-decisions__rows" aria-label={title}>
      {groups.map((group) => (
        <PriorityRow key={group.id} group={group} decisions={decisions} onOpen={onOpen} badge={badge(group)} detail={detail?.(group)} showWaiting={showWaiting} />
      ))}
    </ul>
  );
  if (collapsed) return <Disclosure label={`${title} (${groups.length})`}>{list}</Disclosure>;
  return (
    <section className="ds-decisions__block" aria-label={title}>
      <h2 className="ds-decisions__block-title">
        <Badge size="sm" color={color}>
          {title}
        </Badge>
        <span className="ds-decisions__muted">{groups.length}</span>
      </h2>
      {list}
    </section>
  );
}
