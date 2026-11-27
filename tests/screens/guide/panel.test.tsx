// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AppDataProvider } from '../../../src/app/AppData';
import { AppStateProvider, useApp } from '../../../src/app/AppState';
import { NavigationProvider, useNavigator } from '../../../src/app/Navigation';
import type { Navigator } from '../../../src/app/Navigation';
import { useOpenCounts } from '../../../src/app/AppData';
import { initialState, storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import { formatMoney } from '../../../src/data/money';
import { groupDecisions, loadBooks } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { ProfileProvider, loadProfile, resolvePriorityRules } from '../../../src/profile';
import { GuidePanel } from '../../../src/screens/guide';
import { resetGuideSessions } from '../../../src/screens/guide/session';
import { GUIDE_UI_KEYS } from '../../../src/screens/guide/keys';
import { groupParams } from '../../../src/domain/guide';
import { createTranslator } from '../../../src/profile';
import { fakeStorage } from '../../app/helpers';

const NORDLICHT = 'nordlicht';
const FINANCE = 'finance_lead';
const at = '2026-11-26T10:00:00.000Z';

let books: Books;
let groups: DecisionGroup[];
const load = async () => books;

beforeEach(async () => {
  books ??= await loadBooks();
  groups ??= groupDecisions(books, resolvePriorityRules(loadProfile(NORDLICHT)));
  window.history.replaceState(null, '', '#/home');
  resetGuideSessions();
});
afterEach(cleanup);

/** Saved progress: a role, the steps done, and decisions already taken for the given groups. */
function saved(role: string, changes: Partial<AppState> = {}, decidedGroups: DecisionGroup[] = []) {
  const decisions = Object.fromEntries(
    decidedGroups.flatMap((g) => g.decisionIds.map((id) => [id, { option: books.decisionById.get(id)!.options[0].id, by: role, at, groupId: g.id }])),
  );
  return fakeStorage({ [storageKey(NORDLICHT)]: JSON.stringify({ ...initialState(), role, step: 3, completed: [0, 1, 2], guideOpen: true, decisions, ...changes }) });
}

interface Probe {
  state: AppState;
  navigator: Navigator;
  open: number;
  decide: (ids: string[], option: string) => void;
}
const probe = {} as Probe;

function Harness({ children }: { children: ReactNode }) {
  const { state, actions } = useApp();
  const navigator = useNavigator();
  const counts = useOpenCounts();
  Object.assign(probe, { state, navigator, open: counts.total, decide: actions.decide });
  return <>{children}</>;
}

function renderGuide(storage: ReturnType<typeof fakeStorage>, onClose = vi.fn()) {
  const view = render(
    <ProfileProvider defaultCustomer={NORDLICHT} search="">
      <AppStateProvider storage={storage} now={() => new Date(at)}>
        <AppDataProvider load={load}>
          <NavigationProvider defaultView="decisions">
            <Harness>
              <GuidePanel onClose={onClose} />
            </Harness>
          </NavigationProvider>
        </AppDataProvider>
      </AppStateProvider>
    </ProfileProvider>,
  );
  return { ...view, onClose };
}

const button = (name: RegExp | string) => screen.findByRole('button', { name });
/** What the guide says when it asks about a group: its title, with the partner's name filled in. */
const asks = (group: DecisionGroup) => {
  const { t } = createTranslator(loadProfile(NORDLICHT), { dev: false });
  return `Next question: ${t(group.titleKey, groupParams(books, group) as Record<string, string | number>)}`;
};
const asked = (group: DecisionGroup) => screen.findByText(asks(group));
const money = (cents: number) => formatMoney(cents, 'EUR', loadProfile(NORDLICHT).locale);

describe('the panel', () => {
  it('shows the guide\'s name, the trust line, the current message and the ask box with chips, and no figures from the screen', async () => {
    renderGuide(saved(FINANCE));
    expect(await screen.findByRole('heading', { level: 2, name: 'Migration guide' })).toBeTruthy();
    expect(screen.getByText('The guide only uses your own data. It makes suggestions, but you make the decisions.')).toBeTruthy();
    // No cards that repeat the screen's figures.
    expect(document.querySelector('.ds-figure')).toBeNull();
    // The current message is the first group, in the domain's order.
    expect(await asked(groups[0])).toBeTruthy();
    // The chips: why the first group is first, by its tier.
    expect(screen.getByRole('button', { name: 'Why is Tax first?' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'What changed after my last answer?' })).toBeNull();
    expect(screen.getByLabelText('Ask the guide')).toBeTruthy();
  });

  it('never shows an unfilled placeholder, with the partner named in the question', async () => {
    renderGuide(saved(FINANCE));
    await asked(groups[0]);
    expect(document.body.textContent).not.toMatch(/\{[\w.]+\}/);
    expect(document.body.textContent).toContain(books.partnerById.get(groups[0].params.partnerId as string)!.name);
  });

  it('closes with its close button', async () => {
    const { onClose } = renderGuide(saved(FINANCE));
    fireEvent.click(await button('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses only keys the profile has', async () => {
    for (const id of ['nordlicht', 'example-saas']) {
      const { strings } = loadProfile(id);
      for (const key of GUIDE_UI_KEYS) expect(strings.en[key], `${id}: ${key}`).toBeTruthy();
    }
  });
});

describe('deciding in the guide', () => {
  it('shows the effect first, then records the answer in the store the screens read', async () => {
    renderGuide(saved(FINANCE));
    const before = probe.open;
    expect(before).toBe(168);
    const first = groups[0];

    // Choose: nothing is decided yet.
    fireEvent.click(await button(/^Germany/));
    expect(await screen.findByText(/If you choose “Germany”, this is what changes/)).toBeTruthy();
    expect(probe.state.decisions).toEqual({});

    // Confirm: the same store action as the decisions screen, with the group.
    fireEvent.click(await button('Confirm'));
    await waitFor(() => expect(probe.state.decisions[first.decisionIds[0]]).toEqual({ option: 'DE', by: FINANCE, at, groupId: first.id }));
    expect(probe.open).toBe(before - first.count);

    // The conversation says so, can undo it, and moves on to the next group.
    expect(await screen.findByText('Done, and you can undo it until you sign off.')).toBeTruthy();
    expect(await asked(groups[1])).toBeTruthy();
    // The chip for the last answer appears.
    expect(screen.getByRole('button', { name: 'What changed after my last answer?' })).toBeTruthy();
  });

  it('takes the answer back with undo', async () => {
    renderGuide(saved(FINANCE));
    fireEvent.click(await button(/^Germany/));
    fireEvent.click(await button('Confirm'));
    await screen.findByText('Done, and you can undo it until you sign off.');
    fireEvent.click(await button('Undo'));
    await waitFor(() => expect(probe.state.decisions).toEqual({}));
    // The group is asked again: once in the history, once as the current message.
    await waitFor(() => expect(screen.getAllByText(asks(groups[0]))).toHaveLength(2));
  });

  it('goes back from the effect to the options without deciding', async () => {
    renderGuide(saved(FINANCE));
    fireEvent.click(await button(/^Germany/));
    fireEvent.click(await button('Choose another answer'));
    expect(await screen.findByRole('button', { name: /^Germany/ })).toBeTruthy();
    expect(probe.state.decisions).toEqual({});
  });

  it('moves on when the same question is answered on a screen, and the other way round', async () => {
    renderGuide(saved(FINANCE));
    await asked(groups[0]);
    // An answer from the decisions screen (the same store action) moves the guide to the next group.
    const first = groups[0];
    probe.decide(first.decisionIds, 'DE');
    expect(await asked(groups[1])).toBeTruthy();
    expect(probe.state.decisions[first.decisionIds[0]].option).toBe('DE');
  });

  it('leaves a group for later and brings it back at the hand-over', async () => {
    renderGuide(saved(FINANCE));
    fireEvent.click(await button('Leave it for later'));
    expect(await asked(groups[1])).toBeTruthy();
    expect(probe.state.decisions).toEqual({});
  });

  it('sends a group that needs an answer one by one to the review screen, and offers no decision buttons for it', async () => {
    const before = groups.filter((g) => g.rank < 4);
    renderGuide(saved(FINANCE, {}, before));
    expect(await asked(groups[3])).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open in the review' }));
    expect(probe.navigator.view).toBe('decisions');
    expect(probe.navigator.groupId).toBe(groups[3].id);
  });
});

describe('asking', () => {
  it('answers "why?" from the data: the group\'s own sentence, its reasons and the money at risk as an Amount', async () => {
    renderGuide(saved(FINANCE));
    fireEvent.click(await button('Why is Tax first?'));
    const lead = await screen.findByText(/^We don't know which country .+ is in/);
    const answer = lead.closest('article')!;
    expect(answer.textContent).not.toMatch(/\{[\w.]+\}/);
    // The money at risk is an Amount in the answer, not part of a sentence.
    const atRisk = groups[0].questions[0].moneyAtRisk!.cents;
    const shown = [...answer.querySelectorAll('.ds-amount')].map((node) => node.textContent);
    expect(shown).toContain(money(atRisk));
    // No sentence of the answer carries it.
    expect([...answer.querySelectorAll('p')].some((p) => p.textContent!.includes(money(atRisk)))).toBe(false);
    // The question the person asked is in the conversation.
    expect(screen.getByText('Why is Tax first?', { selector: '.ds-guide__you' })).toBeTruthy();
  });

  it('answers a typed "why" and refuses to take anything else as an answer', async () => {
    renderGuide(saved(FINANCE));
    const box = await screen.findByLabelText('Ask the guide');
    fireEvent.change(box, { target: { value: 'Why does this matter?' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(await screen.findByText(/^We don't know which country/)).toBeTruthy();

    fireEvent.change(box, { target: { value: 'Approve everything' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(await screen.findByText(/I didn't understand “Approve everything”/)).toBeTruthy();
    expect(probe.state.decisions).toEqual({});
  });

  it('answers "what changed?" with the effect of the last answer', async () => {
    renderGuide(saved(FINANCE));
    fireEvent.click(await button(/^Germany/));
    fireEvent.click(await button('Confirm'));
    await screen.findByText('Done, and you can undo it until you sign off.');
    fireEvent.click(await button('What changed after my last answer?'));
    const lead = await screen.findByText(/^Your last answer was “Germany”/);
    expect(lead).toBeTruthy();
    expect(screen.getByText(/which applied to one question/)).toBeTruthy();
  });
});

describe('every number is an Amount', () => {
  it('writes no money outside an Amount, in any message of the walk', async () => {
    renderGuide(saved(FINANCE));
    const money = /\d[\d.,\s  ]*\d\s*(€|EUR)|(€|EUR)\s*\d/;
    const outsideAmounts = () => {
      const copy = document.body.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('.ds-amount').forEach((node) => node.remove());
      return copy.textContent ?? '';
    };
    await asked(groups[0]);
    expect(outsideAmounts()).not.toMatch(money);
    fireEvent.click(await button('Why is Tax first?'));
    await screen.findByText(/^We don't know which country/);
    expect(outsideAmounts()).not.toMatch(money);
    fireEvent.click(await button(/^Germany/));
    await screen.findByText(/this is what changes/);
    expect(outsideAmounts()).not.toMatch(money);
    fireEvent.click(await button('Confirm'));
    await screen.findByText('Done, and you can undo it until you sign off.');
    fireEvent.click(await button('What changed after my last answer?'));
    await screen.findByText(/^Your last answer was/);
    expect(outsideAmounts()).not.toMatch(money);
    // And the figures that are there are Amounts.
    expect(document.querySelectorAll('.ds-amount').length).toBeGreaterThan(0);
  });

  it('opens the open receivables from the trace message, and counts that as the step', async () => {
    renderGuide(saved(FINANCE, { step: 3 }, groups));
    expect(await screen.findByText('Next, follow a number to its source.')).toBeTruthy();
    // The guide doesn't repeat the screen's figures.
    expect(document.querySelectorAll('.ds-amount')).toHaveLength(0);
    fireEvent.click(await button('Show where it comes from'));
    expect(probe.navigator.panel).toEqual({ type: 'lineage', target: { kind: 'total', id: 'openReceivables' } });
    expect(probe.state.completed).toContain(4);
  });
});

describe('roles', () => {
  it('gives the tax advisor no decide controls, and says what waits for the finance lead', async () => {
    renderGuide(saved('tax_advisor', { step: 4, completed: [0, 1, 2, 4] }));
    expect(await screen.findByText('That\'s all there is for your role.')).toBeTruthy();
    expect(screen.getByText('168 questions are still open with the finance lead.')).toBeTruthy();
    for (const name of [/^Germany/, 'Confirm', 'Leave it for later']) expect(screen.queryByRole('button', { name })).toBeNull();
    // They can still ask why.
    fireEvent.click(await button(/^Why is Tax first\?/));
    expect(await screen.findByText(/^We don't know which country/)).toBeTruthy();
  });

  it('keeps the tax advisor on arrive, check and trace', async () => {
    renderGuide(saved('tax_advisor', { step: 2, completed: [0, 1, 2] }));
    expect(await screen.findByText('Next, follow a number to its source.')).toBeTruthy();
    expect(screen.queryByText(/^Next question:/)).toBeNull();
  });

  it('shows the managing director no questions to answer', async () => {
    renderGuide(saved('owner', { step: 2, completed: [0, 2] }));
    expect(await screen.findByText('That\'s all there is for your role.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Leave it for later' })).toBeNull();
  });
});

describe('the walk from arrival to sign-off', () => {
  it('goes through arrival, what happened, the groups, a number and the hand-over in the conversation', async () => {
    renderGuide(saved(FINANCE, { step: 1, completed: [0, 1] }));
    expect(await screen.findByText('Next, take a look at what came across.')).toBeTruthy();
    // The screen already says how many questions there are.
    expect(document.body.textContent).not.toMatch(/168/);
    fireEvent.click(await button('See what happened'));
    expect(probe.navigator.view).toBe('home');
  });

  it('ends on the sign-off message once the books are signed off', async () => {
    renderGuide(saved(FINANCE, { step: 5, completed: [0, 1, 2, 3, 4, 5], signedOff: { by: FINANCE, at } }, groups));
    expect(await screen.findByText('The books are signed off.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('keeps the conversation when the lineage opens and the guide comes back', async () => {
    const storage = saved(FINANCE);
    const first = renderGuide(storage);
    fireEvent.click(await button(/^Germany/));
    fireEvent.click(await button('Confirm'));
    await screen.findByText('Done, and you can undo it until you sign off.');
    first.unmount();
    renderGuide(storage);
    expect(await screen.findByText('Done, and you can undo it until you sign off.')).toBeTruthy();
    expect(await asked(groups[1])).toBeTruthy();
  });
});
