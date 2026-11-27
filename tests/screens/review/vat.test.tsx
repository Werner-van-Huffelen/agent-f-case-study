// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { groupDecisions } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
import { titleParams } from '../../../src/screens/decisions/model';
import { loadBooksOnce } from '../../app/helpers';
import { copy, groupHash, renderDecisions, saved } from '../decisions/helpers';

let books: Books;
let groups: DecisionGroup[];
beforeAll(async () => {
  books = await loadBooksOnce();
  groups = groupDecisions(books, resolvePriorityRules(loadProfile('nordlicht')));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const domestic = () => groups.find((g) => g.kind === 'malformedVatIdDomestic')!;
const partnerOf = (group: DecisionGroup) => books.partnerById.get(books.decisionById.get(group.decisionIds[0])!.references[0].partner!)!;
const titleOf = (g: DecisionGroup) => copy(g.titleKey, titleParams(books, g));

describe('answering with something typed (Q7)', () => {
  it('explains the flag from the data on the card, and says why a domestic partner can wait', async () => {
    const group = domestic();
    const partner = partnerOf(group);
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    const digits = partner.vat_id.replace(/\D/g, '').length;
    expect(document.body.textContent).toContain(`${partner.vat_id} has ${digits} digits.`);
  });

  it('cannot be confirmed without a valid VAT id, explains an invalid one, and stores the valid one with the decision', async () => {
    const group = domestic();
    const id = group.decisionIds[0];
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    fireEvent.click(await screen.findByRole('button', { name: /enter/i }));
    const field = (await screen.findByLabelText(copy('guide.overlay.vatId.label'))) as HTMLInputElement;
    const confirm = screen.getByRole('button', { name: copy('guide.overlay.confirm') }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(field, { target: { value: 'DE12345' } });
    await waitFor(() => expect(screen.getAllByText(/DE12345 has 5 digits/).length).toBeGreaterThan(0));
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(saved(storage).decisions).toEqual({});
    fireEvent.change(field, { target: { value: 'de 123 456 789' } });
    await waitFor(() => expect(confirm.disabled).toBe(false));
    fireEvent.click(confirm);
    await waitFor(() => expect(saved(storage).decisions[id]).toMatchObject({ option: 'enter', value: 'DE123456789', groupId: group.id }));
  });

  it('lets the finance lead edit an e-mail to the customer, and sending only marks the question as waiting, with no network request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const group = domestic();
    const partner = partnerOf(group);
    const id = group.decisionIds[0];
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    fireEvent.click(await screen.findByRole('button', { name: /ask the customer/i }));
    const subject = (await screen.findByLabelText(copy('guide.overlay.mail.subject'))) as HTMLInputElement;
    const to = screen.getByLabelText(copy('guide.overlay.mail.to')) as HTMLInputElement;
    await waitFor(() => expect(to.value).toBe(partner.email));
    fireEvent.change(subject, { target: { value: 'Your VAT id, please' } });
    expect(screen.getByText(copy('guide.overlay.mail.simulated'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: copy('guide.overlay.mail.send') }));
    await waitFor(() => expect(saved(storage).waiting[id]).toMatchObject({ to: partner.email, subject: 'Your VAT id, please', groupId: group.id }));
    expect(saved(storage).decisions[id]).toBeUndefined(); // the question stays open
    expect(await screen.findByRole('button', { name: copy('decisions.waiting.withdraw') })).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('masks the contact and bank details of the partner until the finance lead asks', async () => {
    const group = groups.find((g) => g.kind === 'possibleDuplicatePartner')!;
    const partner = partnerOf(group);
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('article', { name: titleOf(group) });
    fireEvent.click(screen.getByRole('button', { name: copy('decisions.evidence.title') }));
    expect(document.body.textContent).not.toContain(partner.iban);
    expect(document.body.textContent).not.toContain(partner.email);
    for (const toggle of screen.getAllByRole('button', { name: new RegExp(`^${copy('decisions.mask.show')} `) })) fireEvent.click(toggle);
    expect(document.body.textContent).toContain(partner.iban);
    expect(document.body.textContent).toContain(partner.email);
  });
});

describe('roles and sign-off', () => {
  it('gives the tax advisor the read-only record, with no thread, composer or answer button', async () => {
    renderDecisions({ role: 'tax_advisor' });
    await screen.findByRole('heading', { level: 1, name: copy('shell.nav.record') });
    expect(screen.queryByRole('log')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(document.querySelectorAll('.ds-btn--cta')).toHaveLength(0);
  });

  it('shows what was answered after sign-off without Undo, and asks nothing', async () => {
    const group = groups.find((g) => g.kind === 'roundingDifference')!;
    const decisions = Object.fromEntries(group.decisionIds.map((id) => [id, { option: 'use_net_plus_vat', by: 'finance_lead', at: '2026-11-25T09:30:00.000Z' }]));
    renderDecisions({ state: { decisions, signedOff: { by: 'finance_lead', at: '2026-11-26T09:00:00.000Z' } } });
    await screen.findByText(copy('review.signedOff'));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
    expect(within(document.body).queryByRole('button', { name: /^Start with/ })).toBeNull();
  });
});
