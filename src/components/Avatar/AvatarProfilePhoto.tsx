import React from 'react';
import type { AvatarProfilePhotoProps } from './Avatar.types';

const AvatarProfilePhoto: React.FC<AvatarProfilePhotoProps> = ({
  src,
  alt = '',
  placeholder = false,
  initials,
  size = 'md',
  verified = true,
  className = '',
}) => {
  const showImage = src && !placeholder && !initials;
  const showInitials = !src && initials;
  const showPlaceholder = !src && !initials;

  return (
    <div
      className={[
        'ds-avatar-profile',
        `ds-avatar-profile--${size}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="ds-avatar-profile__circle">
        {showImage && <img src={src} alt={alt} className="ds-avatar-profile__img" />}
        {showInitials && <span className="ds-avatar-profile__initials">{initials}</span>}
        {showPlaceholder && (
          <svg className="ds-avatar-profile__placeholder" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
          </svg>
        )}
      </div>

      {verified && (
        <span className="ds-avatar-profile__verified">
          <svg viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="12" fill="rgb(6,5,0)" />
            <path d="M17 8.5L10.12 15.38 7 12.25" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      )}
    </div>
  );
};

AvatarProfilePhoto.displayName = 'AvatarProfilePhoto';

export { AvatarProfilePhoto };
