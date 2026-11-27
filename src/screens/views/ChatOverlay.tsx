import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { Icon } from '../../components';
import { useT } from '../../profile';
import { GuidePanel } from '../guide';
import './views.css';

/** The key that opens and hides the chat: ⌘/ (Ctrl+/ elsewhere). Not ⌘K (the palette) or ⌘\ (the sidebar). */
export const isChatShortcut = (event: Pick<KeyboardEvent | globalThis.KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>): boolean =>
  (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key === '/';

/** The element that has focus, unless it is just the page. */
const focused = (): HTMLElement | null => (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null);

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The guide's chat, on every screen but the review (decision 118). Hidden it is a small "Ask" bar; open it is a compact
 * thread with a composer, floating over the bottom right of the content card. The open or hidden choice is the
 * app's own (`guideOpen`), so it is remembered. ⌘/ opens or hides it, Esc hides it, and focus goes back to where it came from.
 */
export function ChatOverlay({ open, onOpenChange }: Props) {
  const t = useT();
  const panel = useRef<HTMLElement>(null);
  const bar = useRef<HTMLButtonElement>(null);
  const cameFrom = useRef<HTMLElement | null>(null);
  const was = useRef(open);

  // ⌘/ opens it; from inside it hides it again.
  const state = useRef({ open, onOpenChange });
  state.current = { open, onOpenChange };
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isChatShortcut(event)) return;
      event.preventDefault();
      const { open: isOpen, onOpenChange: change } = state.current;
      if (!isOpen) {
        cameFrom.current = focused();
        change(true);
      } else if (panel.current?.contains(document.activeElement)) change(false);
      else focusComposer(panel.current);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Opening puts the cursor in the composer; hiding puts focus back where it was (or on the bar).
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    if (open) {
      cameFrom.current ??= focused();
      focusComposer(panel.current);
    } else {
      const target = cameFrom.current && document.contains(cameFrom.current) && !panel.current?.contains(cameFrom.current) ? cameFrom.current : bar.current;
      cameFrom.current = null;
      (target ?? bar.current)?.focus();
    }
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      // The lineage panel also closes on Esc, from the document: this one is only for the chat.
      event.stopPropagation();
      onOpenChange(false);
    }
  };

  if (!open) {
    return (
      <button
        ref={bar}
        type="button"
        className="ds-chat__bar"
        aria-label={t('views.chat.bar.label')}
        aria-expanded={false}
        aria-keyshortcuts="Meta+/ Control+/"
        onClick={() => {
          cameFrom.current = focused();
          onOpenChange(true);
        }}
      >
        <Icon name="message-question-circle" size={20} />
        <span>{t('views.chat.bar')}</span>
        <kbd className="ds-chat__key" aria-hidden="true">
          {t('views.chat.shortcut')}
        </kbd>
      </button>
    );
  }

  return (
    <aside ref={panel} className="ds-chat" aria-label={t('shell.panel.guide')} aria-keyshortcuts="Meta+/ Control+/" onKeyDown={onKeyDown}>
      <GuidePanel variant="overlay" onClose={() => onOpenChange(false)} closeLabel={t('views.chat.hide')} closeAriaLabel={t('views.chat.hide.label')} placeholder={t('views.chat.placeholder')} />
    </aside>
  );
}

function focusComposer(root: HTMLElement | null): void {
  // The panel mounts in the same commit; wait a frame for the field.
  const find = (tries: number) => {
    const field = root?.querySelector<HTMLElement>('textarea, input[type="text"]');
    if (field) field.focus();
    else if (tries > 0) window.requestAnimationFrame(() => find(tries - 1));
  };
  find(5);
}
