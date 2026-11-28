import type { ReactNode } from 'react';

export interface AskBoxSuggestion {
  key: string;
  label: string;
}

export interface AskBoxOption {
  key: string;
  label: string;
  /** A second, muted part of the option. */
  detail?: string;
  /** Anything else the option shows, such as an amount. */
  extra?: ReactNode;
}

export interface AskBoxProps {
  /** Accessible name of the text field (visible or not). */
  label: string;
  placeholder?: string;
  /** Accessible name of the send button, e.g. "Send". */
  sendLabel: string;
  /** Called with the trimmed text when the customer sends. */
  onSend: (text: string) => void;
  suggestions?: AskBoxSuggestion[];
  /** Accessible name of the suggestions group. */
  suggestionsLabel?: string;
  /** What a chip does: put its text in the field, or send it straight away. */
  suggestionMode?: 'fill' | 'send';
  /** Called with the text as it changes (and with "" once it was sent), so the screen can offer matches. */
  onChange?: (text: string) => void;
  /** Matches for what is typed, shown as a list under the field's label while it is open. Esc closes it. */
  autoSuggest?: AskBoxOption[];
  /** Accessible name of the list of matches. */
  autoSuggestLabel?: string;
  /** Called when a match is chosen, with the keyboard or the pointer. */
  onPick?: (key: string) => void;
  /** A line under the field that explains why nothing matches. */
  hint?: string | null;
  /** Start with this text in the field. */
  defaultValue?: string;
  /** Shows a paperclip that opens the file picker; called with the files chosen. Nothing is uploaded by the box. */
  onAttach?: (files: File[]) => void;
  /** Accessible name of the paperclip, e.g. "Attach a file". */
  attachLabel?: string;
  /** The file types the picker offers, as the input's `accept`. */
  accept?: string;
  className?: string;
}
