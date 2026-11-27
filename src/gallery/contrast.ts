import colorsCss from '../styles/colors.css?raw';
import themeCss from '../styles/theme.css?raw';

/** The signal colours (Q5): where each is used, and the two CSS variables whose contrast we check. */
export interface SignalPair {
  name: string;
  /** What it marks, in the app. */
  use: string;
  text: string;
  background: string;
}

export const SIGNAL_PAIRS: SignalPair[] = [
  { name: 'Badge error', use: 'Do now, failed load', text: '--ds-c-b42318', background: '--ds-c-fef2f1' },
  { name: 'Badge warning', use: 'Next, finding, provisional, open check', text: '--ds-c-b54708', background: '--ds-c-fff9eb' },
  { name: 'Badge success', use: 'Done, decided, succeeded, balanced', text: '--ds-c-067647', background: '--ds-c-ecfcf2' },
  { name: 'Badge gray', use: 'Can wait, open', text: '--ds-c-61615b', background: '--ds-neutral-50' },
  { name: 'Badge blue light', use: 'Quick, suggested', text: '--ds-c-026aa2', background: '--ds-c-f0f9ff' },
  { name: 'Badge blue', use: 'Running, waiting on someone', text: '--ds-c-175cd3', background: '--ds-c-eff8ff' },
  { name: 'Figure, error', use: 'Do now count on a card', text: '--ds-c-b42318', background: '--ds-surface' },
  { name: 'Figure, warning', use: 'Next and found counts on a card', text: '--ds-c-b54708', background: '--ds-surface' },
  { name: 'Review muted text', use: 'Source lines, labels and minutes on the review cards', text: '--ds-c-61615b', background: '--ds-neutral-50' },
  { name: 'Sidebar rail, error', use: 'To review count, collapsed', text: '--ds-white', background: '--ds-c-b42318' },
];

type Rgb = [number, number, number];

/** Reads `--name: value` declarations; later files win, like the cascade. */
function variables(...sheets: string[]): Map<string, string> {
  const found = new Map<string, string>();
  for (const sheet of sheets) for (const match of sheet.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) found.set(match[1], match[2].trim());
  return found;
}

function parse(value: string, vars: Map<string, string>): Rgb {
  const ref = value.match(/^var\((--[\w-]+)\)$/);
  if (ref) return parse(vars.get(ref[1]) ?? '', vars);
  const rgb = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as Rgb;
  throw new Error(`Cannot read the colour "${value}"`);
}

function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const v = channel / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

/** WCAG contrast ratio of the two colours, from the stylesheets the app loads (the theme wins over the base). */
export function contrastOf(pair: SignalPair, sheets: string[] = [colorsCss, themeCss]): number {
  const vars = variables(...sheets);
  const [a, b] = [luminance(parse(vars.get(pair.text) ?? '', vars)), luminance(parse(vars.get(pair.background) ?? '', vars))];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
