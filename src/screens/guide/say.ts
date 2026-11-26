import type { Translator } from '../../profile';
import type { GuideLine, GuideText } from '../../domain/guide';

/** A message in words: its string key with its values, nested messages (a group's title in a sentence) first. */
export function say(t: Translator['t'], message: GuideText): string {
  const params: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(message.params ?? {})) params[name] = typeof value === 'object' ? say(t, value) : value;
  return t(message.key, params);
}

/** A line of a turn: a message, or the engine's own words as they are. */
export const sayLine = (t: Translator['t'], line: GuideLine): string => ('raw' in line ? line.raw : say(t, line));

/** A button's label: a message, or the engine's own option label. */
export const sayLabel = (t: Translator['t'], label: GuideText | { raw: string }): string => ('raw' in label ? label.raw : say(t, label));
