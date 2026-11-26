import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

interface Options {
  open: boolean;
  onClose: () => void;
  containerRef: RefObject<HTMLElement | null>;
  /** Keep Tab inside the container (Modal, CommandPalette). */
  trapFocus?: boolean;
}

interface OpenDialog {
  container: HTMLElement | null;
}

/** Open dialogs, last opened on top. Only the top one reacts to Esc and Tab. */
const openDialogs: OpenDialog[] = [];

/** Focus target when the opener left the document: the dialog underneath, else the main region. */
function focusFallback() {
  const below = openDialogs[openDialogs.length - 1]?.container;
  const target = below ?? document.querySelector<HTMLElement>('main, [role="main"]');
  if (!target) return;
  if (!target.hasAttribute('tabindex') && !target.matches(FOCUSABLE)) target.setAttribute('tabindex', '-1');
  target.focus();
}

/**
 * Shared dialog behaviour: moves focus in on open (to `[data-autofocus]` if present,
 * else the first focusable element), closes on Esc, optionally traps Tab, and returns
 * focus to whatever had it before the dialog opened (or a fallback if that left the page).
 * With several dialogs open, only the top one handles Esc and Tab.
 */
export function useDialogBehavior({ open, onClose, containerRef, trapFocus = false }: Options) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const container = containerRef.current;
    const entry: OpenDialog = { container };
    openDialogs.push(entry);
    const target =
      container?.querySelector<HTMLElement>('[data-autofocus]') ??
      container?.querySelector<HTMLElement>(FOCUSABLE) ??
      container;
    target?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== entry) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (trapFocus && e.key === 'Tab' && container) {
        const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (items.length === 0) {
          e.preventDefault();
          container.focus();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === container)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const at = openDialogs.indexOf(entry);
      if (at >= 0) openDialogs.splice(at, 1);
      if (opener && opener !== document.body && opener.isConnected) opener.focus();
      else focusFallback();
    };
  }, [open, trapFocus, containerRef]);
}
