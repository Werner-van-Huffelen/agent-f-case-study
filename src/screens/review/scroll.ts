// The next question comes to the middle of the screen (decision 185): the conversation's scroll container
// glides there with an ease-out, so the eye follows it; under reduced motion it is there at once.

/** The nearest ancestor that scrolls: the content card, or the page outside the shell. */
function scrollerOf(element: HTMLElement): HTMLElement {
  for (let el = element.parentElement; el; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) return el;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const running = new WeakMap<HTMLElement, number>();

/**
 * Scrolls so `element` sits in the middle of what is visible above `cover` (the sticky chatbox). A turn
 * taller than that space starts near its top instead, so its beginning is never cut off. `spacer`, an
 * empty block under the thread, grows when the turn is too near the end to reach the middle.
 */
export function centreInView(element: HTMLElement, cover?: HTMLElement | null, spacer?: HTMLElement | null, duration = 480): void {
  const scroller = scrollerOf(element);
  const from = scroller.scrollTop;
  // Where the scroll should end, measured again every frame: a turn may still grow while it glides in.
  const target = (): number => {
    const box = scroller === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
    const bottom = cover ? Math.min(box.bottom, cover.getBoundingClientRect().top) : box.bottom;
    const space = bottom - box.top;
    const rect = element.getBoundingClientRect();
    const offset = rect.height > space - 48 ? rect.top - box.top - 24 : rect.top + rect.height / 2 - (box.top + space / 2);
    const wanted = scroller.scrollTop + offset;
    // The last turn has nothing below it to scroll into: the spacer under the thread grows just enough.
    const short = wanted - (scroller.scrollHeight - scroller.clientHeight);
    if (spacer && short > 0) spacer.style.setProperty('height', `${spacer.offsetHeight + Math.ceil(short)}px`);
    return Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, wanted));
  };
  const previous = running.get(scroller);
  if (previous !== undefined) cancelAnimationFrame(previous);
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || typeof requestAnimationFrame !== 'function') {
    scroller.scrollTop = target();
    return;
  }
  if (Math.abs(target() - from) < 2) return;
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    scroller.scrollTop = from + (target() - from) * easeOut(t);
    if (t < 1) running.set(scroller, requestAnimationFrame(step));
    else running.delete(scroller);
  };
  running.set(scroller, requestAnimationFrame(step));
}
