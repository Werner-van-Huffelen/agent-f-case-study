// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { copy, renderDecisions } from '../decisions/helpers';

// Decisions 173 and 177: a paperclip in the review's chatbox. A CSV is read in the browser and its rows can be
// added to the right list; a PDF or a photo gets an example reading marked Demo. Nothing is uploaded.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function attach(file: File) {
  renderDecisions();
  fireEvent.click(await screen.findByRole('button', { name: copy('review.start') }));
  await screen.findByRole('article');
  const input = document.querySelector('.ds-askbox__file') as HTMLInputElement;
  expect(screen.getByRole('button', { name: copy('review.attach.label') })).toBeTruthy();
  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() => expect(document.querySelector('.ds-review__file-name')?.textContent).toBe(file.name));
}

describe('attaching a file in the chatbox', () => {
  it('reads a CSV of suppliers and adds the new ones, without any network call', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await attach(new File(['Name;Land;Typ\nAlpha Test GmbH;DE;Lieferant\nBeta Test AG;AT;Lieferant\n'], 'lieferanten.csv', { type: 'text/csv' }));
    const card = await screen.findByRole('article', { name: copy('review.upload.title.supplier', { count: 2 }) });
    expect(card.textContent).toContain('Alpha Test GmbH');
    fireEvent.click(screen.getByRole('button', { name: copy('review.upload.add.supplier', { count: 2 }) }));
    expect(await screen.findByText(copy('review.upload.added', { count: 2, list: copy('review.upload.list.supplier') }))).toBeTruthy();
    // The question that waited is asked again.
    expect(await screen.findByText(copy('review.lead.back'))).toBeTruthy();
    expect(fetchSpy.mock.calls.filter((c) => !String(c[0]).startsWith('data:'))).toEqual([]);
  });

  it('asks customers or suppliers when the file does not say', async () => {
    await attach(new File(['Name;Land\nAlpha Test GmbH;DE\n'], 'partner.csv', { type: 'text/csv' }));
    expect(await screen.findByRole('button', { name: copy('review.upload.as.customer') })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: copy('review.upload.notNow') }));
    expect(await screen.findByText(copy('review.upload.skipped', { file: 'partner.csv' }))).toBeTruthy();
  });

  it('marks the reading of a PDF as Demo', async () => {
    await attach(new File(['%PDF-1.4'], 'RE-2026-118.pdf', { type: 'application/pdf' }));
    const card = await screen.findByRole('article', { name: copy('review.upload.title.invoice.one') });
    expect(card.textContent).toContain(copy('upload.demo'));
    expect(card.textContent).toContain(copy('review.upload.demoNote'));
    expect(card.textContent).toContain('RE-2026-118');
  });

  it('asks for a CSV when a spreadsheet is attached', async () => {
    await attach(new File(['PK'], 'kunden.xlsx'));
    expect(await screen.findByText(copy('review.upload.sheet', { file: 'kunden.xlsx' }))).toBeTruthy();
  });

  it('lists what was added under Your changes, where it can be taken back', async () => {
    await attach(new File(['Name;Land;Typ\nAlpha Test GmbH;DE;Lieferant\n'], 'lieferanten.csv', { type: 'text/csv' }));
    fireEvent.click(await screen.findByRole('button', { name: copy('review.upload.add.supplier', { count: 1 }) }));
    fireEvent.click(await screen.findByRole('tab', { name: copy('changes.tab.changes', { count: 1 }) }));
    const changes = await screen.findByRole('region', { name: copy('changes.title') });
    expect(changes.textContent).toContain('Alpha Test GmbH');
    expect(changes.textContent).toContain(copy('changes.added.supplier', { file: 'lieferanten.csv' }));
    fireEvent.click(screen.getByRole('button', { name: copy('changes.added.remove') }));
    expect(await screen.findByText(copy('changes.empty.title'))).toBeTruthy();
  });

  it('reads a JSON file of customers too (decision 212)', async () => {
    await attach(new File(['[{"name":"Alpha Test GmbH","country":"DE"}]'], 'kunden.json', { type: 'application/json' }));
    expect(await screen.findByRole('article', { name: copy('review.upload.title.customer.one') })).toBeTruthy();
  });
});
