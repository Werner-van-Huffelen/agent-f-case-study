import { Icon } from '../Icons';
import type { TimelineProps, TimelineStatus } from './Timeline.types';

const MARKER_ICON: Partial<Record<TimelineStatus, string>> = { done: 'check', failed: 'x-close' };

/** Every step stays visible, in order. A failed step is never hidden by a later success. */
const Timeline = ({ steps, ariaLabel, className = '' }: TimelineProps) => (
  <ol aria-label={ariaLabel} className={['ds-timeline', className].filter(Boolean).join(' ')}>
    {steps.map((step) => (
      <li key={step.key} className={`ds-timeline__step ds-timeline__step--${step.status}`}>
        <span className={`ds-timeline__marker ds-timeline__marker--${step.status}`} aria-hidden="true">
          {MARKER_ICON[step.status] && <Icon name={MARKER_ICON[step.status]!} size={12} />}
        </span>
        <div className="ds-timeline__content">
          <div className="ds-timeline__row">
            <span className="ds-timeline__title">{step.title}</span>
            <span className={`ds-timeline__status ds-timeline__status--${step.status}`}>{step.statusLabel}</span>
            {step.meta && <span className="ds-timeline__meta">{step.meta}</span>}
          </div>
          {step.description && <p className="ds-timeline__description">{step.description}</p>}
        </div>
      </li>
    ))}
  </ol>
);

Timeline.displayName = 'Timeline';

export { Timeline };
export default Timeline;
