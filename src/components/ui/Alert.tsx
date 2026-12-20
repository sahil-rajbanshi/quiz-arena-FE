import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

type AlertTone = 'error' | 'warning' | 'success' | 'info';

interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  details?: string[];
  action?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const ICONS = {
  error: AlertCircle,
  warning: AlertTriangle,
  success: CheckCircle2,
  info: Info,
} as const;

export function Alert({
  tone = 'info',
  title,
  children,
  details,
  action,
  onDismiss,
  className = '',
}: AlertProps) {
  const Icon = ICONS[tone];
  return (
    <div className={`alert alert--${tone} ${className}`.trim()} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={19} className="alert__icon" aria-hidden="true" />
      <div className="alert__body">
        {title && <p className="alert__title">{title}</p>}
        {children && <div className="alert__text">{children}</div>}
        {details && details.length > 0 && (
          <ul className="alert__details">
            {details.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        )}
        {action && <div className="alert__action">{action}</div>}
      </div>
      {onDismiss && (
        <button type="button" className="alert__close" onClick={onDismiss} aria-label="Dismiss">
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
