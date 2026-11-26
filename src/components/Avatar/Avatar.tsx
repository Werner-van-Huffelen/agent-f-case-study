import React from 'react';
import type { AvatarProps } from './Avatar.types';

const Avatar: React.FC<AvatarProps> = ({
  src,
  alt = '',
  size = 'md',
  placeholder = false,
  initials,
  statusIcon = 'none',
  companyLogo,
  className = '',
}) => {
  const showImage = src && !placeholder && !initials;
  const showInitials = !src && initials;
  const showPlaceholder = !src && !initials;

  return (
    <div
      className={[
        'ds-avatar',
        `ds-avatar--${size}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="ds-avatar__circle">
        {showImage && <img src={src} alt={alt} className="ds-avatar__img" />}
        {showInitials && <span className="ds-avatar__initials">{initials}</span>}
        {showPlaceholder && (
          <svg className="ds-avatar__placeholder" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
          </svg>
        )}
      </div>

      {statusIcon === 'online' && <span className="ds-avatar__online" />}
      {statusIcon === 'company' && companyLogo && (
        <span className="ds-avatar__company">{companyLogo}</span>
      )}
      {statusIcon === 'verified' && (
        <span className="ds-avatar__verified">
          <svg viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="8" fill="rgb(6,5,0)" />
            <path d="M11.33 5.67L6.75 10.25 4.67 8.17" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      )}
    </div>
  );
};

Avatar.displayName = 'Avatar';

export { Avatar };
export default Avatar;
