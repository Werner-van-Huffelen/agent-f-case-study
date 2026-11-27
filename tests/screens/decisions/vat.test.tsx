// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { groupDecisions } from '../../../src/domain';
import type { Books, DecisionGroup } from '../../../src/domain';
import { loadProfile, resolvePriorityRules } from '../../../src/profile';
import { titleParams } from '../../../src/screens/decisions/model';
import { loadBooksOnce } from '../../app/helpers';
import { copy, groupHash, renderDecisions, saved } from './helpers';

let books: Books;
let groups: DecisionGroup[];
beforeAll(async () => {
  books = await loadBooksOnce();
  groups = groupDecisions(books, resolvePriorityRules(loadProfile('nordlicht')));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const domestic = () => groups.find((g) => g.kind === 'malformedVatIdDomestic')!;
const partnerOf = (group: DecisionGroup) => books.partnerById.get(books.decisionById.get(group.decisionIds[0])!.references[0].partner!)!;
const titleOf = (g: DecisionGroup) => copy(g.titleKey, titleParams(books, g));

describe('answering with a typed VAT id (Q7)', () => {
  it('explains the flag from the data, with its source row on demand, and says why a domestic partner can wait', async () => {
    const group = domestic();
    const partner = partnerOf(group);
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    const digits = partner.vat_id.replace(/\D/g, '').length;
    expect(document.body.textContent).toContain(`${partner.vat_id} has ${digits} digits.`);
    expect(document.body.textContent).toContain(copy('decisions.vat.domestic'));
    expect(document.body.textContent).toContain(copy('decisions.vat.source', { file: partner.source.file, row: partner.source.row, load: partner.source.load }));
    // The engine's line about zero-rated invoices doesn't belong on a domestic partner.
    expect(document.body.textContent).not.toContain(books.decisionById.get(group.decisionIds[0])!.question);
  });

  it('cannot be confirmed without a valid VAT id, explains an invalid one, and stores the valid one with the decision', async () => {
    const group = domestic();
    const id = group.decisionIds[0];
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    fireEvent.click(await screen.findByRole('radio', { name: /enter/i }));
    const dialog = within(await screen.findByRole('dialog'));
    const field = dialog.getByLabelText(copy('guide.overlay.vatId.label')) as HTMLInputElement;
    expect(document.activeElement).toBe(field);
    const confirm = dialog.getByRole('button', { name: copy('guide.overlay.confirm') }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(dialog.getByText(copy('guide.overlay.vatId.hint'))).toBeTruthy();
    fireEvent.change(field, { target: { value: 'DE12345' } });
    expect(dialog.getByText(/DE12345 has 5 digits/)).toBeTruthy();
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(saved(storage).decisions).toEqual({});
    fireEvent.change(field, { target: { value: 'de 123 456 789' } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await waitFor(() => expect(saved(storage).decisions[id]).toMatchObject({ option: 'enter', value: 'DE123456789', groupId: group.id }));
  });

  it('shows the effect on one line before the confirm, and the page cannot confirm an option that needs a value', async () => {
    const group = domestic();
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    fireEvent.click(await screen.findByRole('radio', { name: /enter/i }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: copy('decisions.confirm') })).toBeNull();
    expect(screen.getByRole('button', { name: copy('decisions.input.continue') })).toBeTruthy();
  });

  it('lets the finance lead edit an e-mail to the customer, and sending only marks the question as waiting, with no network request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const group = domestic();
    const partner = partnerOf(group);
    const id = group.decisionIds[0];
    const { storage } = renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    fireEvent.click(await screen.findByRole('radio', { name: /ask the customer/i }));
    const dialog = within(await screen.findByRole('dialog'));
    const subject = dialog.getByLabelText(copy('guide.overlay.mail.subject')) as HTMLInputElement;
    const to = dialog.getByLabelText(copy('guide.overlay.mail.to')) as HTMLInputElement;
    expect(to.value).toBe(partner.email);
    fireEvent.change(subject, { target: { value: 'Your VAT id, please' } });
    expect(dialog.getByText(copy('guide.overlay.mail.simulated'))).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: copy('guide.overlay.mail.send') }));
    await waitFor(() => expect(saved(storage).waiting[id]).toMatchObject({ to: partner.email, subject: 'Your VAT id, please', groupId: group.id }));
    expect(saved(storage).decisions[id]).toBeUndefined(); // the question stays open
    expect(await screen.findByText(copy('decisions.waiting.title'))).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('shows the question as waiting for a reply in To review', async () => {
    const group = domestic();
    const state = { waiting: { [group.decisionIds[0]]: { by: 'finance_lead', at: '2026-11-25T09:30:00.000Z', to: 'a@b.c', subject: 's', body: 'b' } } };
    renderDecisions({ state });
    await screen.findByRole('heading', { level: 1, name: copy('shell.nav.review') });
    const row = Array.from(document.querySelectorAll('.ds-decisions__item')).find((item) => item.textContent!.includes(titleOf(group)))!;
    expect(row.textContent).toContain(copy('decisions.waiting.badge'));
  });

  it('masks the contact details of the partner until the finance lead asks', async () => {
    const group = domestic();
    const partner = partnerOf(group);
    renderDecisions({ hash: groupHash(group.id) });
    await screen.findByRole('heading', { level: 1, name: titleOf(group) });
    fireEvent.click(screen.getByRole('button', { name: copy('decisions.evidence.title') }));
    expect(document.body.textContent).not.toContain(partner.email);
    expect(document.body.textContent).not.toContain(partner.iban);
    expect(document.body.textContent).not.toContain(partner.contact_person);
  });
});
