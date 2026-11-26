export type TimelineStatus = 'done' | 'failed' | 'running' | 'waiting';

export interface TimelineStep {
  key: string;
  title: string;
  status: TimelineStatus;
  /** The status in words, so it never relies on colour alone (e.g. "Failed"). */
  statusLabel: string;
  description?: string;
  /** Small trailing text such as a time or a count. */
  meta?: string;
}

export interface TimelineProps {
  steps: TimelineStep[];
  /** Accessible name of the list. */
  ariaLabel: string;
  className?: string;
}
