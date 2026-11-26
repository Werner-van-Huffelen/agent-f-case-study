import React from 'react';
import type { DatePickerModalProps } from './DatePicker.types';
import { Calendar } from './Calendar';

const DatePickerModal: React.FC<DatePickerModalProps> = ({
  open = false,
  onClose,
  type = 'dual-dates',
  selectedDate,
  startDate,
  endDate,
  viewMonth,
  onSelect,
  onApply,
  onCancel,
  className = '',
}) => {
  if (!open) return null;

  const month1 = viewMonth || new Date();
  const month2 = new Date(month1.getFullYear(), month1.getMonth() + 1, 1);

  return (
    <div className={`ds-datepicker-modal ${className}`.trim()}>
      <div className="ds-datepicker-modal__overlay" onClick={onClose} />
      <div className="ds-datepicker-modal__content">
        <div className="ds-datepicker-modal__header">
          <h3 className="ds-datepicker-modal__title">
            {type === 'single-date' ? 'Select date' : 'Select dates'}
          </h3>
          <button type="button" className="ds-datepicker-modal__close" onClick={onClose} aria-label="Close">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="ds-datepicker-modal__calendars">
          <Calendar
            viewMonth={month1}
            selectedDate={type === 'single-date' ? selectedDate : undefined}
            startDate={type === 'dual-dates' ? startDate : undefined}
            endDate={type === 'dual-dates' ? endDate : undefined}
            onSelect={onSelect}
          />
          {type === 'dual-dates' && (
            <Calendar
              viewMonth={month2}
              startDate={startDate}
              endDate={endDate}
              onSelect={onSelect}
            />
          )}
        </div>

        <div className="ds-datepicker-modal__actions">
          <button type="button" className="ds-datepicker-modal__btn ds-datepicker-modal__btn--cancel" onClick={onCancel || onClose}>
            Cancel
          </button>
          <button type="button" className="ds-datepicker-modal__btn ds-datepicker-modal__btn--apply" onClick={onApply}>
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};

DatePickerModal.displayName = 'DatePickerModal';
export { DatePickerModal };
