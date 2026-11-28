// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { centreInView } from '../../../src/screens/review/scroll';

// Decision 185: the next question comes to the middle of what is visible above the chatbox.
afterEach(() => vi.unstubAllGlobals());

/** A scroller 0–600px with content 2000px tall, a turn at `top` (in content) of `height`, and the chatbox from 500px. */
function setup(top: number, height: number, contentHeight = 2000) {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const scroller = document.createElement('div');
  scroller.style.overflowY = 'auto';
  const turn = document.createElement('section');
  const cover = document.createElement('div');
  const spacer = document.createElement('div');
  scroller.append(turn, spacer);
  document.body.append(scroller, cover);
  let extra = 0;
  Object.defineProperty(spacer, 'offsetHeight', { get: () => extra });
  spacer.style.setProperty = ((name: string, value: string) => { if (name === 'height') extra = parseInt(value, 10); }) as never;
  Object.defineProperty(scroller, 'scrollHeight', { get: () => contentHeight + extra });
  Object.defineProperty(scroller, 'clientHeight', { get: () => 600 });
  scroller.getBoundingClientRect = () => ({ top: 0, bottom: 600 }) as DOMRect;
  cover.getBoundingClientRect = () => ({ top: 500 }) as DOMRect;
  turn.getBoundingClientRect = () => ({ top: top - scroller.scrollTop, height }) as DOMRect;
  return { scroller, turn, cover, spacer, extra: () => extra };
}

describe('centreInView', () => {
  it('puts a turn in the middle of the space above the chatbox', () => {
    const { scroller, turn, cover, spacer } = setup(1000, 200);
    centreInView(turn, cover, spacer);
    // Middle of 0–500 is 250; the turn's middle is at 1100 in the content.
    expect(scroller.scrollTop).toBe(850);
  });

  it('starts a turn taller than the space near its top', () => {
    const { scroller, turn, cover, spacer } = setup(1000, 700);
    centreInView(turn, cover, spacer);
    expect(scroller.scrollTop).toBe(976);
  });

  it('grows the spacer when the last turn is too near the end to reach the middle', () => {
    const { scroller, turn, cover, spacer, extra } = setup(1700, 200);
    centreInView(turn, cover, spacer);
    expect(extra()).toBe(150);
    expect(scroller.scrollTop).toBe(1550);
  });
});
