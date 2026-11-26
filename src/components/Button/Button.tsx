import { forwardRef } from 'react';
import type { ButtonProps } from './Button.types';
import { Loader2 } from './Loader2';

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      size = 'md',
      hierarchy = 'brand',
      iconOnly = false,
      iconLeading,
      iconTrailing,
      loading = false,
      loadingText,
      disabled = false,
      className = '',
      ...props
    },
    ref
  ) => {
    const isLink = hierarchy === 'link-color' || hierarchy === 'link-gray';
    const isDisabled = disabled || loading;

    const sizeClasses = getSizeClasses(size, iconOnly, isLink);
    const hierarchyClasses = getHierarchyClasses(hierarchy, isDisabled);
    const stateClasses = getStateClasses(isDisabled);
    const iconSize = getIconSize(size);

    return (
      <button
        ref={ref}
        disabled={isDisabled}
        className={[
          'ds-btn',
          `ds-btn--${size}`,
          `ds-btn--${hierarchy}`,
          iconOnly ? 'ds-btn--icon-only' : '',
          loading ? 'ds-btn--loading' : '',
          disabled ? 'ds-btn--disabled' : '',
          sizeClasses,
          hierarchyClasses,
          stateClasses,
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      >
        {loading && (
          <Loader2 size={iconSize} className="ds-btn__spinner" />
        )}

        {!loading && iconLeading && !iconOnly && (
          <span className="ds-btn__icon" style={{ width: iconSize, height: iconSize }}>
            {iconLeading}
          </span>
        )}

        {iconOnly && !loading ? (
          <span className="ds-btn__icon" style={{ width: iconSize, height: iconSize }}>
            {iconLeading}
          </span>
        ) : null}

        {!iconOnly && (loading ? loadingText || children : children) && (
          <span className="ds-btn__text-padding">
            <span className="ds-btn__text">
              {loading && loadingText ? loadingText : children}
            </span>
          </span>
        )}

        {!loading && iconTrailing && !iconOnly && (
          <span className="ds-btn__icon" style={{ width: iconSize, height: iconSize }}>
            {iconTrailing}
          </span>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';

function getSizeClasses(size: ButtonProps['size'], iconOnly: boolean, isLink: boolean): string {
  if (isLink) return 'ds-btn--link';
  if (iconOnly) {
    const map = { sm: 'ds-btn--sq-36', md: 'ds-btn--sq-40', lg: 'ds-btn--sq-44', xl: 'ds-btn--sq-48' };
    return map[size || 'md'];
  }
  const map = { sm: 'ds-btn--sm', md: 'ds-btn--md', lg: 'ds-btn--lg', xl: 'ds-btn--xl' };
  return map[size || 'md'];
}

function getHierarchyClasses(hierarchy: ButtonProps['hierarchy'], isDisabled: boolean): string {
  if (isDisabled) return '';
  const map: Record<string, string> = {
    cta: 'ds-btn--cta',
    brand: 'ds-btn--brand',
    primary: 'ds-btn--primary',
    secondary: 'ds-btn--secondary',
    'link-color': 'ds-btn--link-color',
    'link-gray': 'ds-btn--link-gray',
  };
  return map[hierarchy || 'brand'] || '';
}

function getStateClasses(isDisabled: boolean): string {
  if (isDisabled) return 'ds-btn--state-disabled';
  return '';
}

function getIconSize(size: ButtonProps['size']): number {
  const map = { sm: 20, md: 20, lg: 20, xl: 20 };
  return map[size || 'md'];
}

export { Button };
export default Button;
