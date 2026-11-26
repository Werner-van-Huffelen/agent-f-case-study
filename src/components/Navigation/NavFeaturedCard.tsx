import React from 'react';
import type { NavFeaturedCardProps } from './Navigation.types';

const NavFeaturedCard: React.FC<NavFeaturedCardProps> = ({
  title,
  description,
  showCloseButton = true,
  onClose,
  progress,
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
          <div className="ds-nav-featured__progress-bar">
            <div
              className="ds-nav-featured__progress-fill"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
          <span className="ds-nav-featured__progress-text">{progress}%</span>
        </div>
      )}

      {children}
    </div>
  );
};

NavFeaturedCard.displayName = 'NavFeaturedCard';
export { NavFeaturedCard };
