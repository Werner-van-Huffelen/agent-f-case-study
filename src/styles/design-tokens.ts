// Design Tokens
// Single source of truth for spacing, color, typography, and other design primitives.

// --- Spacing ---
export const spacing = {
  'space-1': '0.25rem',   // 4px
  'space-2': '0.5rem',    // 8px
  'space-3': '0.75rem',   // 12px
  'space-4': '1rem',      // 16px
  'space-5': '1.25rem',   // 20px
  'space-6': '1.5rem',    // 24px
  'space-7': '1.75rem',   // 28px
  'space-8': '2rem',      // 32px
  'space-9': '2.5rem',    // 40px
  'space-10': '3rem',     // 48px
  'space-11': '4rem',     // 64px
  'space-12': '6rem',     // 96px
} as const;

// --- Colors (Design system) ---
export const colors = {
  brand: {
    DEFAULT: '#c8a84e',
    light: '#d4b85e',
    dark: '#b8962e',
  },
  primary: {
    DEFAULT: 'rgb(6, 5, 0)',       // #060500
    hover: 'rgb(49, 48, 43)',      // #31302B
    text: '#ffffff',
  },
  secondary: {
    DEFAULT: 'rgb(234, 233, 232)', // #EAE9E8
    hover: 'rgb(216, 216, 216)',   // #D8D8D8
    text: 'rgb(6, 5, 0)',
  },
  neutral: {
    50: 'rgb(238, 238, 236)',   // #EEEEE  — disabled fill
    100: 'rgb(234, 233, 232)',  // #EAE9E8
    200: 'rgb(216, 216, 216)',  // #D8D8D8 — disabled border
    300: 'rgb(168, 167, 165)',  // #A8A7A5 — disabled text
    800: 'rgb(49, 48, 43)',     // #31302B
    900: 'rgb(6, 5, 0)',        // #060500
    950: '#171303',             // Brand text on light bg
  },
  semantic: {
    success: '#16a34a',
    warning: '#ca8a04',
    error: '#dc2626',
    info: '#2563eb',
  },
} as const;

// --- Typography ---
export const typography = {
  fontFamily: {
    sans: "'Inter Variable', system-ui, -apple-system, sans-serif",
    mono: "'Fira Code', 'Courier New', monospace",
  },
  fontSize: {
    xs: '0.75rem',     // 12px
    sm: '0.875rem',    // 14px
    base: '1rem',      // 16px
    lg: '1.125rem',    // 18px
    xl: '1.25rem',     // 20px
    '2xl': '1.5rem',   // 24px
    '3xl': '1.875rem', // 30px
    '4xl': '2.25rem',  // 36px
  },
  fontWeight: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
  lineHeight: {
    tight: 1.25,
    normal: 1.5,
    relaxed: 1.75,
  },
} as const;

// --- Border Radius ---
export const borderRadius = {
  none: '0',
  sm: '0.25rem',   // 4px
  md: '0.375rem',  // 6px
  lg: '0.5rem',    // 8px
  xl: '0.75rem',   // 12px
  '2xl': '1rem',   // 16px
  full: '9999px',
} as const;

// --- Shadows ---
export const shadows = {
  sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
  lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
  xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
} as const;

// --- Breakpoints ---
export const breakpoints = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1536px',
} as const;

// --- Button Tokens (extracted from Figma Buttons/Button component) ---
export const buttonTokens = {
  sizes: {
    sm: { height: 36, paddingY: 8, paddingX: 12, gap: 4, fontSize: 14, lineHeight: 20, iconSize: 20, iconOnlyPadding: 8 },
    md: { height: 40, paddingY: 10, paddingX: 14, gap: 4, fontSize: 14, lineHeight: 20, iconSize: 20, iconOnlyPadding: 10 },
    lg: { height: 44, paddingY: 10, paddingX: 16, gap: 6, fontSize: 16, lineHeight: 24, iconSize: 20, iconOnlyPadding: 12 },
    xl: { height: 48, paddingY: 12, paddingX: 18, gap: 6, fontSize: 16, lineHeight: 24, iconSize: 20, iconOnlyPadding: 14 },
  },
  hierarchy: {
    brand:      { bg: 'linear-gradient(180deg, #c8a84e 0%, #b8962e 100%)', bgHover: 'linear-gradient(180deg, #d4b85e 0%, #c8a84e 100%)', text: '#171303', border: 'transparent' },
    primary:    { bg: 'rgb(6, 5, 0)',       bgHover: 'rgb(49, 48, 43)',     text: '#ffffff',      border: 'transparent' },
    secondary:  { bg: 'rgb(234, 233, 232)', bgHover: 'rgb(216, 216, 216)',  text: 'rgb(6, 5, 0)', border: 'transparent' },
    linkColor:  { bg: 'transparent',        bgHover: 'transparent',         text: '#b8962e',      border: 'transparent' },
    linkGray:   { bg: 'transparent',        bgHover: 'transparent',         text: 'rgb(49, 48, 43)', border: 'transparent' },
  },
  disabled: {
    brand:     { bg: 'rgb(234, 233, 232)', text: 'rgb(168, 167, 165)', border: 'rgb(216, 216, 216)' },
    primary:   { bg: 'rgb(238, 238, 236)', text: 'rgb(168, 167, 165)', border: 'transparent' },
    secondary: { bg: 'rgb(238, 238, 236)', text: 'rgb(168, 167, 165)', border: 'transparent' },
    link:      { bg: 'transparent',        text: 'rgb(168, 167, 165)', border: 'transparent' },
  },
  loading: {
    secondary: { bg: 'rgb(49, 48, 43)', text: '#ffffff' },
  },
  borderRadius: 4,
  textPadding: 2,
  fontFamily: "'Inter Variable', system-ui, -apple-system, sans-serif",
  fontWeight: 600,
} as const;

// --- Design Token Collections ---
// Manifest mapping token collections to their source files and modes.
export const designTokenConfig = {
  name: 'Design Tokens',
  collections: {
    colorModes: {
      id: '1',
      name: 'Color modes',
      modes: {
        light: '1. Color modes.Light mode.tokens.json',
        dark: '1. Color modes.Dark mode.tokens.json',
      },
    },
    radius: {
      id: '2',
      name: 'Radius',
      modes: {
        default: '2. Radius.Mode 1.tokens.json',
      },
    },
    spacing: {
      id: '3',
      name: 'Spacing',
      modes: {
        default: '3. Spacing.Mode 1.tokens.json',
      },
    },
    widths: {
      id: '4',
      name: 'Widths',
      modes: {
        default: '4. Widths.Mode 1.tokens.json',
      },
    },
    containers: {
      id: '5',
      name: 'Containers',
      modes: {
        value: '5. Containers.Value.tokens.json',
      },
    },
    typography: {
      id: '6',
      name: 'Typography',
      modes: {
        value: '6. Typography.Value.tokens.json',
      },
    },
    primitives: {
      name: 'Primitives',
      modes: {
        style: 'Primitives.Style.tokens.json',
      },
    },
  },
  styles: {
    text: 'text.styles.tokens.json',
    effect: 'effect.styles.tokens.json',
    color: 'color.styles.tokens.json',
    grid: 'grid.styles.tokens.json',
  },
} as const;

// --- Type Helpers ---
export type SpacingToken = keyof typeof spacing;
export type ColorScale = keyof typeof colors.primary;
export type FontSize = keyof typeof typography.fontSize;
export type BreakpointKey = keyof typeof breakpoints;
export type TokenCollection = keyof typeof designTokenConfig.collections;
export type StyleCategory = keyof typeof designTokenConfig.styles;
