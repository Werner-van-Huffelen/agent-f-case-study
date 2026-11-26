import React from 'react';
import type { CalendarHeaderProps } from './Calendar.types';

const VIEWS = [
  { key: 'month' as const, label: 'Month' },
  { key: 'week' as const, label: 'Week' },
  { key: 'day' as const, label: 'Day' },
];

const CalendarHeader: React.FC<CalendarHeaderProps> = ({
  title,
  supportingText,
  badge,
  currentView = 'month',
  onViewChange,
  onPrev,
  onNext,
  onToday,
  className = '',
}) => {
  return (
    <div className={`ds-cal-header ${className}`.trim()}>
      <div className="ds-cal-header__left">
        <div className="ds-cal-header__title-group">
          <h2 className="ds-cal-header__title">{title}</h2>
          {badge}
        </div>
        {supportingText && (
          <p className="ds-cal-header__supporting">{supportingText}</p>
        )}
      </div>

      <div className="ds-cal-header__right">
        <div className="ds-cal-header__nav">
          <button type="button" className="ds-cal-header__nav-btn" onClick={onPrev} aria-label="Previous">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12.5 15L7.5 10L12.5 5" />
            </svg>
          </button>
          <button type="button" className="ds-cal-header__today-btn" onClick={onToday}>
            Today
          </button>
          <button type="button" className="ds-cal-header__nav-btn" onClick={onNext} aria-label="Next">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7.5 5L12.5 10L7.5 15" />
            </svg>
          </button>
        </div>

        <div className="ds-cal-header__view-switcher">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              type="button"
              className={`ds-cal-header__view-btn ${currentView === v.key ? 'ds-cal-header__view-btn--active' : ''}`}
              onClick={() => onViewChange?.(v.key)}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

CalendarHeader.displayName = 'CalendarHeader';
export { CalendarHeader };
