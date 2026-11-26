import React from 'react';
import type { CalendarEvent as CalendarEventType } from './Calendar.types';

interface CalendarEventProps {
  event: CalendarEventType;
  variant?: 'month' | 'day-week';
  onClick?: (event: CalendarEventType) => void;
}

const CalendarEventItem: React.FC<CalendarEventProps> = ({
  event,
  variant = 'month',
  onClick,
}) => {
  const color = event.color || 'gray';

  if (event.dot) {
    return (
      <span className={`ds-cal-event-dot ds-cal-event-dot--${color}`} />
    );
  }

  return (
    <button
      type="button"
      className={[
        'ds-cal-event',
        `ds-cal-event--${variant}`,
        `ds-cal-event--${color}`,
      ].join(' ')}
      onClick={() => onClick?.(event)}
    >
      <span className="ds-cal-event__title">{event.title}</span>
      {event.time && <span className="ds-cal-event__time">{event.time}</span>}
    </button>
  );
};

CalendarEventItem.displayName = 'CalendarEventItem';
export { CalendarEventItem };
