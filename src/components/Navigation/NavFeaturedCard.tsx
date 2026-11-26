import React from 'react';
import { ProgressBar } from '../ProgressBar';
import type { NavFeaturedCardProps } from './Navigation.types';

const NavFeaturedCard: React.FC<NavFeaturedCardProps> = ({
  title,
  description,
  showCloseButton = true,
  onClose,
  progress,
  progressMax = 100,
  progressLabel,
  image,
  children,
  className = '',
}) => {
  return (
    <div className={`ds-nav-featured ${className}`.trim()}>
      {showCloseButton && (
        <button
          type="button"
          className="ds-nav-featured__close"
          onClick={onClose}
          aria-label="Dismiss"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M12 4L4 12M4 4l8 8" />
          </svg>
        </button>
      )}

      {image && <div className="ds-nav-featured__image">{image}</div>}

      {(title || description) && (
        <div className="ds-nav-featured__text">
          {title && <span className="ds-nav-featured__title">{title}</span>}
          {description && <span className="ds-nav-featured__description">{description}</span>}
        </div>
      )}

      {progress !== undefined && (
        <div className="ds-nav-featured__progress">
          <ProgressBar
            value={progress}
            max={progressMax}
            label={progressLabel ?? `${Math.round((Math.min(progressMax, Math.max(0, progress)) / progressMax) * 100)}%`}
            ariaLabel={title}
          />
        </div>
      )}

      {children}
    </div>
  );
};

NavFeaturedCard.displayName = 'NavFeaturedCard';
export { NavFeaturedCard };
