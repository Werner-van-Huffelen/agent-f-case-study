import React from 'react';
import type { AvatarGroupProps } from './Avatar.types';
import { Avatar } from './Avatar';

const sizeMap = { xs: 'xs', sm: 'sm', md: 'md' } as const;

const AvatarGroup: React.FC<AvatarGroupProps> = ({
  avatars,
  size = 'xs',
  showMore = true,
  moreCount,
  showAddButton = true,
  onAddClick,
  className = '',
}) => {
  const extra = moreCount ?? 0;

  return (
    <div
      className={[
        'ds-avatar-group',
        `ds-avatar-group--${size}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="ds-avatar-group__stack">
        {avatars.map((av, i) => (
          <Avatar
            key={i}
            src={av.src}
            alt={av.alt}
            initials={av.initials}
            size={sizeMap[size]}
          />
        ))}
      </div>

      {showMore && extra > 0 && (
        <span className="ds-avatar-group__more">+{extra}</span>
      )}

      {showAddButton && (
        <button
          type="button"
          className="ds-avatar-group__add"
          onClick={onAddClick}
          aria-label="Add user"
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M8 3.33v9.34M3.33 8h9.34" />
          </svg>
        </button>
      )}
    </div>
  );
};

AvatarGroup.displayName = 'AvatarGroup';

export { AvatarGroup };
export default AvatarGroup;
