import type { BadgeColor } from '../Badge';

export interface StepListItem {
  key: string;
  title: string;
  /** A short line under the title. */
  description?: string;
  /** Urgency in words, e.g. "Do now", "Next", "Can wait". */
  urgencyLabel?: string;
  urgencyColor?: BadgeColor;
  /** Text of the "quick" tag, when this one is quick to answer. */
  quickLabel?: string;
}

export interface StepListGroup {
  key: string;
  /** e.g. "Done", "Up next", "Coming up". */
  title: string;
  items: StepListItem[];
}

export interface StepListProps {
  groups: StepListGroup[];
  /** The item the customer is on. It gets aria-current. */
  currentKey?: string;
  /** Called when an item is chosen (click, Enter or Space). */
  onSelect: (key: string) => void;
  /** The group open at the start. Defaults to the group that holds the current item, else the first. */
  defaultOpenKey?: string;
  /** Accessible name of the list. */
  ariaLabel: string;
  className?: string;
}
