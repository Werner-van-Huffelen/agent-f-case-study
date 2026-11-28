import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { useT } from '../../profile';
import { SearchPanel } from './SearchPanel';
import './views.css';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Search and filter as a drawer on the right, on every screen but the review (decisions 205, 208). There is one
 * search: the page header's search field and ⌘K open this drawer; there is no floating button. Opening puts the
 * cursor in the field, Esc closes it (the shell puts focus back on the header's search field).
 */
export function ChatOverlay({ open, onOpenChange }: Props) {
  const t = useT();
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) focusComposer(panel.current);
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      // The lineage panel also closes on Esc, from the document: this one is only for the search.
      event.stopPropagation();
      onOpenChange(false);
    }
  };

  if (!open) return null;
  return (
    <aside ref={panel} className="ds-chat" aria-label={t('shell.panel.guide')} aria-keyshortcuts="Meta+K Control+K" onKeyDown={onKeyDown}>
      <SearchPanel onClose={() => onOpenChange(false)} closeLabel={t('views.chat.hide')} closeAriaLabel={t('views.chat.hide.label')} />
    </aside>
  );
}

function focusComposer(root: HTMLElement | null): void {
  // The panel mounts in the same commit; wait a frame for the field.
  const find = (tries: number) => {
    // The typing box, not the filter fields above it (decision 248).
    const field = root?.querySelector<HTMLElement>('.ds-askbox textarea') ?? root?.querySelector<HTMLElement>('textarea');
    if (field) field.focus();
    else if (tries > 0) window.requestAnimationFrame(() => find(tries - 1));
  };
  find(5);
}
