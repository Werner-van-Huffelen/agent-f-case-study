import React from 'react';
import type { AvatarLabelGroupProps } from './Avatar.types';
import { Avatar } from './Avatar';

const avatarSizeMap = { sm: 'sm', md: 'md', lg: 'lg', xl: 'xl' } as const;

const AvatarLabelGroup: React.FC<AvatarLabelGroupProps> = ({
  src,
  alt,
  initials,
  size = 'md',
  name,
  secondaryText,
  statusIcon = 'none',
  companyLogo,
  className = '',
}) => {
  return (
    <div
      className={[
        'ds-avatar-label-group',
        `ds-avatar-label-group--${size}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Avatar
        src={src}
        alt={alt}
        initials={initials}
        size={avatarSizeMap[size]}
        statusIcon={statusIcon}
        companyLogo={companyLogo}
      />
      <div className="ds-avatar-label-group__text">
        <span className="ds-avatar-label-group__name">{name}</span>
        {secondaryText && (
          <span className="ds-avatar-label-group__secondary">{secondaryText}</span>
        )}
      </div>
    </div>
  );
};

AvatarLabelGroup.displayName = 'AvatarLabelGroup';

export { AvatarLabelGroup };
