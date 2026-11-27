import { describe, expect, it } from 'vitest';
import { initialState, loadState, reducer, saveState, storageKey } from '../../src/app/state';
import type { AppAction, AppState, StorageLike } from '../../src/app/state';
import { fakeStorage } from './helpers';
import { formatHash, parseHash } from '../../src/app/hash';
import { canOpenView, nextStep, resumeView, stepsFor } from '../../src/app/views';

const run = (actions: AppAction[], from: AppState = initialState()): AppState => actions.reduce(reducer, from);
const AT = '2026-11-26T10:00:00.000Z';

describe('the app state', () => {
  it('starts with no role, no progress and nothing decided', () => {
    expect(initialState()).toEqual({ version: 1, role: null, step: 0, completed: [], decisions: {}, waiting: {}, guideOpen: false, sidebarCollapsed: false, sidebarGuideChoice: null, signedOff: null, quickCheck: {} });
  });

  it('stores the role', () => {
    expect(run([{ type: 'selectRole', role: 'finance_lead' }]).role).toBe('finance_lead');
  });

  it('keeps the furthest step reached, and never goes back', () => {
    expect(run([{ type: 'reach', step: 3 }, { type: 'reach', step: 1 }]).step).toBe(3);
    expect(run([{ type: 'reach', step: 9 }]).step).toBe(0);
  });

  it('completes steps once, in order, and opens the guide when the arrival is done', () => {
    const state = run([{ type: 'completeStep', step: 2 }, { type: 'completeStep', step: 1 }, { type: 'completeStep', step: 1 }]);
    expect(state.completed).toEqual([1, 2]);
    expect(state.guideOpen).toBe(true);
    expect(state.step).toBe(2);
  });

  it('leaves the guide as the person left it when the arrival is completed again', () => {
    const state = run([{ type: 'completeStep', step: 1 }, { type: 'setGuideOpen', open: false }, { type: 'completeStep', step: 1 }]);
    expect(state.guideOpen).toBe(false);
  });

  it('records who decided what and when, for one decision or a whole group', () => {
    const state = run([
      { type: 'selectRole', role: 'finance_lead' },
      { type: 'decide', decisionIds: ['d1', 'd2'], option: 'accept', at: AT, groupId: 'g1' },
    ]);
    expect(state.decisions).toEqual({
      d1: { option: 'accept', by: 'finance_lead', at: AT, groupId: 'g1' },
      d2: { option: 'accept', by: 'finance_lead', at: AT, groupId: 'g1' },
    });
  });

  it('does not decide without a role', () => {
    expect(run([{ type: 'decide', decisionIds: ['d1'], option: 'accept', at: AT }]).decisions).toEqual({});
  });

  it('undoes a decision until sign-off, and not after', () => {
    const decided = run([
      { type: 'selectRole', role: 'finance_lead' },
      { type: 'decide', decisionIds: ['d1', 'd2'], option: 'accept', at: AT },
    ]);
    expect(Object.keys(reducer(decided, { type: 'undo', decisionIds: ['d1'] }).decisions)).toEqual(['d2']);

    const signed = reducer(decided, { type: 'signOff', at: AT });
    expect(signed.signedOff).toEqual({ by: 'finance_lead', at: AT });
    expect(reducer(signed, { type: 'undo', decisionIds: ['d1'] })).toBe(signed);
    expect(reducer(signed, { type: 'decide', decisionIds: ['d3'], option: 'x', at: AT })).toBe(signed);
  });

  it('records the first sign-off only', () => {
    const state = run([{ type: 'selectRole', role: 'finance_lead' }, { type: 'signOff', at: AT }]);
    expect(reducer({ ...state, role: 'owner' }, { type: 'signOff', at: 'later' }).signedOff?.at).toBe(AT);
  });

  it('resets to the start', () => {
    const state = run([{ type: 'selectRole', role: 'owner' }, { type: 'completeStep', step: 2 }, { type: 'reset' }]);
    expect(state).toEqual(initialState());
  });
});

describe('the quick check answers', () => {
  const answer = { status: 'corrected', note: 'We work in German', by: 'finance_lead' } as const;

  it('records an answer per item, replaces it, and takes it back', () => {
    let state = run([{ type: 'answerQuickCheck', items: ['company', 'people'], answer: { status: 'confirmed' } }]);
    expect(state.quickCheck).toEqual({ company: { status: 'confirmed' }, people: { status: 'confirmed' } });
    state = run([{ type: 'answerQuickCheck', items: ['company'], answer }], state);
    expect(state.quickCheck.company).toEqual(answer);
    state = run([{ type: 'answerQuickCheck', items: ['company', 'people'], answer: null }], state);
    expect(state.quickCheck).toEqual({});
  });

  it('survives a reload, drops unusable saved answers, and is cleared by the reset', () => {
    const storage = fakeStorage();
    const state = run([{ type: 'answerQuickCheck', items: ['company'], answer }]);
    saveState(storage, 'nordlicht', state);
    expect(loadState(storage, 'nordlicht').quickCheck).toEqual({ company: answer });

    const broken = { ...state, quickCheck: { company: { status: 'corrected' }, people: 'yes', language: { status: 'confirmed' } } };
    storage.setItem(storageKey('nordlicht'), JSON.stringify(broken));
    expect(loadState(storage, 'nordlicht').quickCheck).toEqual({ language: { status: 'confirmed' } });

    expect(run([{ type: 'reset' }], state).quickCheck).toEqual({});
  });
});

describe('saving and resuming', () => {
  const progress = run([
    { type: 'selectRole', role: 'finance_lead' },
    { type: 'completeStep', step: 0 },
    { type: 'completeStep', step: 1 },
    { type: 'reach', step: 3 },
    { type: 'decide', decisionIds: ['d1'], option: 'accept', at: AT, groupId: 'g1' },
  ]);

  it('gets back what was saved, per customer', () => {
    const storage = fakeStorage();
    saveState(storage, 'acme', progress);
    expect(loadState(storage, 'acme')).toEqual(progress);
    expect(loadState(storage, 'other')).toEqual(initialState());
    expect(storageKey('acme')).not.toBe(storageKey('other'));
  });

  it('starts fresh when nothing, rubbish or an unknown version was saved', () => {
    for (const saved of [undefined, 'not json', '[]', '{"version":2}', 'null']) {
      const storage = fakeStorage(saved === undefined ? {} : { [storageKey('acme')]: saved });
      expect(loadState(storage, 'acme')).toEqual(initialState());
    }
  });

  it('keeps the good fields of a damaged save and drops the rest', () => {
    const storage = fakeStorage({
      [storageKey('acme')]: JSON.stringify({ version: 1, role: 'owner', step: 99, completed: [1, 'x', 7, 1], decisions: { d1: { option: 4 }, d2: { option: 'a', by: 'owner', at: AT } }, guideOpen: 'yes' }),
    });
    expect(loadState(storage, 'acme')).toEqual({
      version: 1,
      role: 'owner',
      step: 0,
      completed: [1],
      decisions: { d2: { option: 'a', by: 'owner', at: AT } },
      waiting: {},
      guideOpen: false,
      sidebarCollapsed: false,
      sidebarGuideChoice: null,
      signedOff: null,
      quickCheck: {},
    });
  });

  it('copes with no storage, and with storage that throws', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadState(null, 'acme')).toEqual(initialState());
    expect(loadState(broken, 'acme')).toEqual(initialState());
    expect(() => saveState(broken, 'acme', progress)).not.toThrow();
    expect(() => saveState(null, 'acme', progress)).not.toThrow();
  });
});

describe('the address', () => {
  it('writes and reads the screen, and a group on the decisions screen', () => {
    expect(formatHash('home')).toBe('#/home');
    expect(parseHash('#/home')).toEqual({ view: 'home', groupId: null });
    const id = 'malformed_vat_id:partner:K00059';
    expect(parseHash(formatHash('decisions', id))).toEqual({ view: 'decisions', groupId: id });
    expect(formatHash('books', id)).toBe('#/books');
  });

  it('names no screen for anything else', () => {
    for (const hash of ['', '#', '#/', '#/nowhere', 'home', '#home']) expect(parseHash(hash), hash).toBeNull();
  });
});

describe('who sees what', () => {
  it('gives each role view its own steps', () => {
    expect(stepsFor('full')).toEqual([1, 2, 3, 4, 5]);
    expect(stepsFor('books')).toEqual([1, 2, 4]);
    expect(stepsFor('overview')).toEqual([2]);
    expect(nextStep(2, 'books')).toBe(4);
    expect(nextStep(5, 'full')).toBeNull();
  });

  it('resumes at the first step left, and at home when all are done', () => {
    expect(resumeView([0], 'full')).toBe('arrival');
    expect(resumeView([0, 1, 2], 'full')).toBe('decisions');
    expect(resumeView([1, 2], 'books')).toBe('books');
    expect(resumeView([], 'overview')).toBe('home');
    expect(resumeView([1, 2, 3, 4, 5], 'full')).toBe('home');
  });

  it('shows the managing director the overview only, and everyone the home screen', () => {
    expect(canOpenView('overview', 'decisions')).toBe(false);
    expect(canOpenView('overview', 'home')).toBe(true);
    expect(canOpenView('books', 'decisions')).toBe(true);
    expect(canOpenView('full', 'handover')).toBe(true);
  });
});

describe('the sidebar choice', () => {
  it('toggles the customer\'s own choice, and a choice made during the automatic collapse apart from it', () => {
    const own = run([{ type: 'toggleSidebar', autoCollapsed: false }]);
    expect(own).toMatchObject({ sidebarCollapsed: true, sidebarGuideChoice: null });
    // The guide is open in a narrow window: collapsed by itself, so the first toggle expands it.
    const during = run([{ type: 'toggleSidebar', autoCollapsed: true }]);
    expect(during).toMatchObject({ sidebarCollapsed: false, sidebarGuideChoice: false });
    expect(run([{ type: 'toggleSidebar', autoCollapsed: true }, { type: 'toggleSidebar', autoCollapsed: true }]).sidebarGuideChoice).toBe(true);
  });

  it('forgets the choice made during the automatic collapse when the guide closes', () => {
    const state = run([{ type: 'setGuideOpen', open: true }, { type: 'toggleSidebar', autoCollapsed: true }, { type: 'setGuideOpen', open: false }]);
    expect(state.sidebarGuideChoice).toBeNull();
  });

  it('is saved and loaded, and rubbish falls back to the default', () => {
    const storage = fakeStorage();
    saveState(storage, 'acme', { ...initialState(), sidebarCollapsed: true, sidebarGuideChoice: false });
    expect(loadState(storage, 'acme')).toMatchObject({ sidebarCollapsed: true, sidebarGuideChoice: false });
    const bad = fakeStorage({ [storageKey('acme')]: JSON.stringify({ version: 1, sidebarCollapsed: 'yes', sidebarGuideChoice: 3 }) });
    expect(loadState(bad, 'acme')).toMatchObject({ sidebarCollapsed: false, sidebarGuideChoice: null });
  });
});
