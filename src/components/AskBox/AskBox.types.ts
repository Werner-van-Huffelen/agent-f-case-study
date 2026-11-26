export interface AskBoxSuggestion {
  key: string;
  label: string;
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
  /** Start with this text in the field. */
  defaultValue?: string;
  className?: string;
}
