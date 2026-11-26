import { Icon } from '../Icons';
import type { AlertProps, AlertVariant } from './Alert.types';

const ICONS: Record<AlertVariant, string> = {
  info: 'info-circle',
  warning: 'alert-triangle',
  error: 'alert-circle',
  success: 'check-circle',
};

const Alert = ({ variant = 'info', title, children, action, className = '' }: AlertProps) => (
  <div
    role={variant === 'error' || variant === 'warning' ? 'alert' : 'status'}
    className={['ds-alert', `ds-alert--${variant}`, className].filter(Boolean).join(' ')}
  >
    <Icon name={ICONS[variant]} size={20} className="ds-alert__icon" />
    <div className="ds-alert__content">
      <p className="ds-alert__title">{title}</p>
      {children && <div className="ds-alert__body">{children}</div>}
      {action && <div className="ds-alert__action">{action}</div>}
    </div>
  </div>
);

Alert.displayName = 'Alert';

export { Alert };
export default Alert;
