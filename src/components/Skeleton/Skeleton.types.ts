export type SkeletonVariant = 'text' | 'block' | 'circle';
export type SkeletonSize = 'sm' | 'md' | 'lg';

export interface SkeletonProps {
  variant?: SkeletonVariant;
  /** text: line height; block and circle: height/diameter (sm 32px, md 64px, lg 128px). */
  size?: SkeletonSize;
  /** Number of text lines (variant "text" only). The last line is shorter. */
  lines?: number;
  /** Optional screen-reader text, e.g. "Loading". Without it the skeleton is silent. */
  label?: string;
  className?: string;
}
