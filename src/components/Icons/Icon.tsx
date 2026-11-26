import React, { useEffect, useState } from 'react';
import type { IconProps } from './Icon.types';

/**
 * Icon component that loads SVG icons from the design system icon set.
 *
 * Icons are 24x24 stroke-based SVGs from the design system (1,173 icons
 * across 19 categories). They use `currentColor` for stroke, making them
 * themeable via CSS `color`.
 *
 * Usage:
 *   <Icon name="arrow-right" />
 *   <Icon name="home-01" size={20} color="rgb(97,97,91)" />
 *   <Icon name="check" size={16} aria-label="Done" />
 */

// Cache for loaded SVG content
const svgCache = new Map<string, string>();

const Icon: React.FC<IconProps> = ({
  name,
  size = 24,
  color,
  className = '',
  'aria-label': ariaLabel,
}) => {
  const [svgContent, setSvgContent] = useState<string>(svgCache.get(name) || '');

  useEffect(() => {
    if (svgCache.has(name)) {
      setSvgContent(svgCache.get(name)!);
      return;
    }

    // Dynamic import of SVG file
    const loadSvg = async () => {
      try {
        const response = await fetch(
          new URL(`./svg/${name}.svg`, import.meta.url).href
        );
        if (response.ok) {
          let text = await response.text();
          // Strip outer <svg> wrapper to get inner paths only
          const match = text.match(/<svg[^>]*>([\s\S]*)<\/svg>/i);
          if (match) {
            text = match[1];
          }
          // Replace hardcoded stroke colors with currentColor
          text = text.replace(/stroke="[^"]*"/g, 'stroke="currentColor"');
          svgCache.set(name, text);
          setSvgContent(text);
        }
      } catch {
        // Icon not found — render nothing
      }
    };

    loadSvg();
  }, [name]);

  const isDecorative = !ariaLabel;

  return (
    <svg
      className={`ds-icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color || 'currentColor'}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={isDecorative ? 'presentation' : 'img'}
      aria-hidden={isDecorative ? true : undefined}
      aria-label={ariaLabel}
      dangerouslySetInnerHTML={{ __html: svgContent }}
    />
  );
};

Icon.displayName = 'Icon';

export { Icon };
export default Icon;
