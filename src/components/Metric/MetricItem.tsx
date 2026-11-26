import React, { useEffect, useRef, useState } from 'react';
import type { MetricItemProps } from './Metric.types';
import { ChangeIndicator } from './ChangeIndicator';
import { ChartMini } from './ChartMini';

/** Parses a display value like "7.523" or "23.7%" into a numeric value, preserving format info. */
function parseDisplayValue(val: string): { num: number; prefix: string; suffix: string; decimals: number; useDot: boolean } {
  const match = val.match(/^([^\d]*)([0-9.,]+)([^\d]*)$/);
  if (!match) return { num: 0, prefix: '', suffix: val, decimals: 0, useDot: false };
  const prefix = match[1];
  const numStr = match[2];
  const suffix = match[3];
  // Detect German formatting: "7.523" = 7523, "23,7" = 23.7
  const hasDotSeparator = numStr.includes('.') && !numStr.includes(',');
  const hasCommaSeparator = numStr.includes(',');
  let cleaned: string;
  let decimals = 0;
  let useDot = false;
  if (hasCommaSeparator) {
    cleaned = numStr.replace(/\./g, '').replace(',', '.');
    decimals = numStr.split(',')[1]?.length || 0;
  } else if (hasDotSeparator) {
    // Check if dot is thousands separator (e.g. "7.523") or decimal (e.g. "23.7")
    const parts = numStr.split('.');
    if (parts.length === 2 && parts[1].length <= 2) {
      // Likely decimal: "23.7"
      cleaned = numStr;
      decimals = parts[1].length;
    } else {
      // Thousands separator: "7.523" or "84.291"
      cleaned = numStr.replace(/\./g, '');
      useDot = true;
      decimals = 0;
    }
  } else {
    cleaned = numStr;
  }
  return { num: parseFloat(cleaned), prefix, suffix, decimals, useDot };
}

function formatValue(num: number, decimals: number, useDot: boolean, prefix: string, suffix: string): string {
  const fixed = num.toFixed(decimals);
  let formatted: string;
  if (useDot) {
    // German thousands separator
    const int = Math.round(num).toString();
    formatted = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  } else if (decimals > 0) {
    formatted = fixed;
  } else {
    formatted = Math.round(num).toString();
  }
  return `${prefix}${formatted}${suffix}`;
}

function useAnimatedValue(targetValue: string, duration = 500): string {
  const [display, setDisplay] = useState(targetValue);
  const rafRef = useRef<number>(0);
  const prevNumRef = useRef<number | null>(null);

  useEffect(() => {
    const target = parseDisplayValue(targetValue);
    const startNum = prevNumRef.current ?? target.num;
    prevNumRef.current = target.num;

    if (startNum === target.num) {
      setDisplay(targetValue);
      return;
    }

    const startTime = performance.now();
    const diff = target.num - startNum;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startNum + diff * eased;
      setDisplay(formatValue(current, target.decimals, target.useDot, target.prefix, target.suffix));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setDisplay(targetValue);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [targetValue, duration]);

  return display;
}

const MetricItem: React.FC<MetricItemProps> = ({
  type = 'simple',
  label,
  value,
  unit,
  change,
  icon,
  chartData,
  showMarkers = true,
  showDropdown = true,
  onDropdownClick,
  showActions = false,
  actions,
  className = '',
}) => {
  const isChartType = type.startsWith('chart');
  const animatedValue = useAnimatedValue(value);
  const isIconType = type.startsWith('icon');

  return (
    <div
      className={[
        'ds-metric',
        `ds-metric--${type}`,
        showActions ? 'ds-metric--has-actions' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Chart types: two-tier card — gray header + white body */}
      {isChartType && (
        <>
          <div className="ds-metric__tier-header">
            <span className="ds-metric__label ds-metric__label--chart">{label}</span>
          </div>
          <div className="ds-metric__tier-body">
            <div className="ds-metric__number-group">
              <span className="ds-metric__value">
                {animatedValue}
                {unit && <span className="ds-metric__unit"> {unit}</span>}
              </span>
              {change && (
                <>
                  <ChangeIndicator
                    type={change.type || '03'}
                    trend={change.trend}
                    value={change.value}
                    icon={change.icon}
                  />
                  {change.comparisonText && (
                    <span className="ds-metric__comparison">{change.comparisonText}</span>
                  )}
                </>
              )}
            </div>
            {chartData && (
              <ChartMini
                data={chartData}
                trend={change?.trend || 'positive'}
                showMarkers={showMarkers}
              />
            )}
          </div>
        </>
      )}

      {/* Non-chart types: original single-content layout */}
      {!isChartType && (
        <div className="ds-metric__content">
          {isIconType && icon && (type === 'icon-01' || type === 'icon-03') && (
            <div className="ds-metric__featured-icon">{icon}</div>
          )}

          <div className="ds-metric__header">
            {isIconType && icon && type === 'icon-04' && (
              <span className="ds-metric__inline-icon">{icon}</span>
            )}
            <span className="ds-metric__label">{label}</span>
          </div>

          <div className="ds-metric__body">
            <div className="ds-metric__number-group">
              <span className="ds-metric__value">
                {animatedValue}
                {unit && <span className="ds-metric__unit"> {unit}</span>}
              </span>
              {change && (
                <>
                  <ChangeIndicator
                    type={change.type || '03'}
                    trend={change.trend}
                    value={change.value}
                    icon={change.icon}
                  />
                  {change.comparisonText && (
                    <span className="ds-metric__comparison">{change.comparisonText}</span>
                  )}
                </>
              )}
            </div>
          </div>

          {isIconType && icon && type === 'icon-02' && (
            <div className="ds-metric__side-icon">{icon}</div>
          )}
        </div>
      )}

      {/* Dropdown menu */}
      {showDropdown && (
        <button
          type="button"
          className="ds-metric__dropdown"
          onClick={onDropdownClick}
          aria-label="More options"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <circle cx="10" cy="4.5" r="1.5" />
            <circle cx="10" cy="10" r="1.5" />
            <circle cx="10" cy="15.5" r="1.5" />
          </svg>
        </button>
      )}

      {/* Actions footer */}
      {showActions && actions && (
        <div className="ds-metric__actions">{actions}</div>
      )}
    </div>
  );
};

MetricItem.displayName = 'MetricItem';
export { MetricItem };
export default MetricItem;
