import type { SkeletonProps } from './Skeleton.types';

const Skeleton = ({ variant = 'text', size = 'md', lines = 1, label, className = '' }: SkeletonProps) => {
  const count = variant === 'text' ? Math.max(1, lines) : 1;
  return (
    <div
      className={['ds-skeleton', `ds-skeleton--${variant}`, className].filter(Boolean).join(' ')}
      role={label ? 'status' : undefined}
      aria-busy={label ? true : undefined}
      aria-hidden={label ? undefined : true}
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={[
            'ds-skeleton__shape',
            `ds-skeleton__shape--${variant}`,
            `ds-skeleton__shape--${size}`,
            variant === 'text' && count > 1 && i === count - 1 ? 'ds-skeleton__shape--short' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        />
      ))}
      {label && <span className="ds-skeleton__label">{label}</span>}
    </div>
  );
};

Skeleton.displayName = 'Skeleton';

export { Skeleton };
export default Skeleton;
