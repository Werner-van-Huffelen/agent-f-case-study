import { describe, expect, it } from 'vitest';
import { getBankTransactions, getInvoices, getPartners, getSummary } from '../../src/data/api';

describe('lineage is complete', () => {
  it('every invoice has a source with file, row and load', async () => {
    const invoices = await getInvoices();
    const incomplete = invoices.filter(
      (i) => !i.source || !i.source.file || !i.source.load || !Number.isInteger(i.source.row) || i.source.row < 1,
    );
    expect(incomplete.map((i) => i.id)).toEqual([]);
  });

  it('every load an invoice refers to exists in summary.loads', async () => {
    const loadIds = new Set((await getSummary()).loads.map((l) => l.id));
    const invoices = await getInvoices();
    expect(invoices.filter((i) => !loadIds.has(i.source.load)).length).toBe(0);
  });

  it('every load named in an invoice history exists in summary.loads', async () => {
    const loadIds = new Set((await getSummary()).loads.map((l) => l.id));
    const missing = (await getInvoices()).flatMap((i) => i.history).filter((h) => !loadIds.has(h.load));
    expect(missing.length).toBe(0);
  });

  it('every invoice has at least one history entry, and 17 are flagged as corrected in a later export', async () => {
    const invoices = await getInvoices();
    expect(invoices.every((i) => i.history.length >= 1)).toBe(true);
    expect(invoices.filter((i) => i.flags.includes('corrected_in_later_export')).length).toBe(
      (await getSummary()).counts.invoices_corrected_in_later_export,
    );
  });

  it('no two invoices come from the same file and row', async () => {
    const keys = (await getInvoices()).map((i) => `${i.source.file}#${i.source.row}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('partners and bank transactions point at loads that exist', async () => {
    const loadIds = new Set((await getSummary()).loads.map((l) => l.id));
    expect((await getPartners()).filter((p) => !loadIds.has(p.source.load)).length).toBe(0);
    expect((await getBankTransactions()).filter((t) => !loadIds.has(t.source.load)).length).toBe(0);
  });

  it('bank transactions come from the successful retry, not from the failed load', async () => {
    const { loads } = await getSummary();
    const failed = loads.find((l) => l.status === 'failed');
    const retry = loads.find((l) => l.retry_of === failed?.id);
    expect(failed?.id).toBe('load-03');
    expect(retry?.status).toBe('succeeded');
    const sources = new Set((await getBankTransactions()).map((t) => t.source.load));
    expect([...sources]).toEqual([retry?.id]);
  });
});
