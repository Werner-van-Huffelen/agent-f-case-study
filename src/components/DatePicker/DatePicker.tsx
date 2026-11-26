import React, { useState, useRef, useEffect, useCallback } from 'react';
import type { DatePickerProps } from './DatePicker.types';
import { Calendar } from './Calendar';

const DEFAULT_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last-7', label: 'Last 7 days' },
  { key: 'last-14', label: 'Last 14 days' },
  { key: 'last-30', label: 'Last 30 days' },
  { key: 'last-90', label: 'Last 3 months' },
  { key: 'last-365', label: 'Last 12 months' },
];

function formatDate(d: Date | null | undefined): string {
  if (!d) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const DatePicker: React.FC<DatePickerProps> = ({
  type = 'single-date',
  placeholder,
  value,
  startDate,
  endDate,
  onChange,
  onRangeChange,
  presetRanges,
  showPresets = true,
  showActions = true,
  disabled = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(value || startDate || new Date());
  const [viewMonth2, setViewMonth2] = useState(() => {
    const d = new Date(viewMonth);
    d.setMonth(d.getMonth() + 1);
    return d;
  });
  const containerRef = useRef<HTMLDivElement>(null);

  const presets = presetRanges || DEFAULT_PRESETS;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSelect = useCallback(
    (date: Date) => {
      if (type === 'single-date') {
        onChange?.(date);
      } else {
        if (!startDate || (startDate && endDate)) {
          onRangeChange?.(date, null);
        } else {
          if (date < startDate) {
            onRangeChange?.(date, startDate);
          } else {
            onRangeChange?.(startDate, date);
          }
        }
      }
    },
    [type, onChange, onRangeChange, startDate, endDate]
  );

  const displayText = type === 'single-date'
    ? (value ? formatDate(value) : (placeholder || 'Select date'))
    : (startDate && endDate
      ? `${formatDate(startDate)} – ${formatDate(endDate)}`
      : (placeholder || 'Select dates'));

  const hasValue = type === 'single-date' ? !!value : !!(startDate && endDate);

  return (
    <div ref={containerRef} className={`ds-datepicker ${open ? 'ds-datepicker--open' : ''} ${className}`.trim()}>
      {/* Trigger */}
      <button
        type="button"
        className={`ds-datepicker__trigger ${hasValue ? 'ds-datepicker__trigger--active' : ''}`}
        onClick={() => !disabled && setOpen(!open)}
        disabled={disabled}
        aria-expanded={open}
      >
        <svg className="ds-datepicker__cal-icon" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2.5" y="3.33" width="15" height="14.17" rx="1.67" />
          <path d="M13.33 1.67v3.33M6.67 1.67v3.33M2.5 8.33h15" />
        </svg>
        <span className={`ds-datepicker__trigger-text ${hasValue ? '' : 'ds-datepicker__trigger-text--placeholder'}`}>
          {displayText}
        </span>
        <svg className="ds-datepicker__chevron" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 7.5L10 12.5L15 7.5" />
        </svg>
      </button>

      {/* Menu */}
      {open && (
        <div className={`ds-datepicker__menu ds-datepicker__menu--${type}`}>
          <div className="ds-datepicker__menu-inner">
            {/* Presets sidebar */}
            {showPresets && type === 'dual-dates' && (
              <div className="ds-datepicker__presets">
                {presets.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    className="ds-datepicker__preset-item"
                    onClick={() => {/* preset logic */}}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}

            {/* Calendar(s) */}
            <div className="ds-datepicker__calendars">
              <Calendar
                viewMonth={viewMonth}
                selectedDate={type === 'single-date' ? value : undefined}
                startDate={type === 'dual-dates' ? startDate : undefined}
                endDate={type === 'dual-dates' ? endDate : undefined}
                onSelect={handleSelect}
                onMonthChange={setViewMonth}
              />
              {type === 'dual-dates' && (
                <Calendar
                  viewMonth={viewMonth2}
                  startDate={startDate}
                  endDate={endDate}
                  onSelect={handleSelect}
                  onMonthChange={setViewMonth2}
                />
              )}
            </div>
          </div>

          {/* Actions */}
          {showActions && (
            <div className="ds-datepicker__actions">
              <button
                type="button"
                className="ds-datepicker__action-btn ds-datepicker__action-btn--cancel"
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ds-datepicker__action-btn ds-datepicker__action-btn--apply"
                onClick={() => setOpen(false)}
              >
                Apply
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

DatePicker.displayName = 'DatePicker';
export { DatePicker };
export default DatePicker;
