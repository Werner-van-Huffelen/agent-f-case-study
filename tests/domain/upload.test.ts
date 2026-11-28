import { describe, expect, it } from 'vitest';
import { parseCsv, parseJson, readUpload } from '../../src/domain/upload';
import { books } from './fixtures';

// Decision 177: a CSV from the review's chatbox is read in the browser; what it holds comes from its columns.
describe('parseCsv', () => {
  it('reads semicolons or commas, quotes, a BOM and Windows line ends', () => {
    expect(parseCsv('﻿Name;Land\r\n"Weber; Söhne KG";DE\r\n')).toEqual([['Name', 'Land'], ['Weber; Söhne KG', 'DE']]);
    expect(parseCsv('name,country\n"Say ""hi"" Ltd",GB\n\n')).toEqual([['name', 'country'], ['Say "hi" Ltd', 'GB']]);
  });
});

describe('readUpload', () => {
  it('tells suppliers from customers by a type column, else by the file name', async () => {
    const b = await books();
    expect(readUpload(b, 'partner.csv', 'Name;Typ;Land\nAlpha Test GmbH;Lieferant;DE\n').kind).toBe('supplier');
    expect(readUpload(b, 'kunden-2026.csv', 'Name;Land\nAlpha Test GmbH;DE\n').kind).toBe('customer');
    const unsure = readUpload(b, 'partner.csv', 'Name;Land\nAlpha Test GmbH;DE\n');
    expect(unsure.kind).toBeNull();
    expect(unsure.partners).toBe(true);
  });

  it('reads invoices by a number and an amount column', async () => {
    const read = readUpload(await books(), 'export.csv', 'Rechnungsnummer;Kunde;Brutto\nZZ-0001;Alpha Test GmbH;119,00\n');
    expect(read.kind).toBe('invoice');
    expect(read.rows).toEqual([{ name: 'ZZ-0001', fields: { Rechnungsnummer: 'ZZ-0001', Kunde: 'Alpha Test GmbH', Brutto: '119,00' }, known: false }]);
  });

  it('marks rows already in the books, by name for partners and by number for invoices', async () => {
    const b = await books();
    const partner = b.partners[0];
    const invoice = b.invoices[0];
    const partners = readUpload(b, 'suppliers.csv', `Name;Country\n${partner.name.toLocaleUpperCase()};DE\nAlpha Test GmbH;DE\n`);
    expect(partners.rows.map((r) => r.known)).toEqual([true, false]);
    const invoices = readUpload(b, 'x.csv', `Invoice number;Amount\n${invoice.id};1\nZZ-0001;1\n`);
    expect(invoices.rows.map((r) => r.known)).toEqual([true, false]);
  });

  it('says nothing when the columns say nothing', async () => {
    expect(readUpload(await books(), 'notes.csv', 'foo;bar\n1;2\n')).toMatchObject({ kind: null, partners: false, rows: [] });
  });
});

describe('uploadDetail', () => {
  it('leaves e-mail addresses and IBANs out of the summary', async () => {
    const { uploadDetail } = await import('../../src/domain/upload');
    expect(uploadDetail({ Name: 'Alpha Test GmbH', Land: 'DE', Mail: 'info@alpha.example', IBAN: 'DE89 3704 0044 0532 0130 00', Typ: 'Lieferant' }, 'Alpha Test GmbH')).toBe('DE · Lieferant');
  });
});

// Decision 212: a JSON file is read the same way, as rows with the objects' keys as columns.
describe('JSON files', () => {
  it('reads an array of objects, or an object holding one, and leaves nested values out', () => {
    expect(parseJson('[{"name":"Alpha Test GmbH","country":"DE","tags":["a"]},{"name":"Beta Test AG","vat":null}]')).toEqual([
      ['name', 'country', 'vat'],
      ['Alpha Test GmbH', 'DE', ''],
      ['Beta Test AG', '', ''],
    ]);
    expect(parseJson('{"suppliers":[{"Name":"Alpha Test GmbH","Land":"DE"}]}')).toEqual([['Name', 'Land'], ['Alpha Test GmbH', 'DE']]);
    expect(parseJson('not json')).toEqual([]);
  });

  it('tells what a JSON file holds, like a CSV', async () => {
    const b = await books();
    expect(readUpload(b, 'lieferanten.json', '[{"Name":"Alpha Test GmbH","Land":"DE"}]').kind).toBe('supplier');
    const invoices = readUpload(b, 'export.json', '{"invoices":[{"invoice_number":"ZZ-0001","gross":119.0}]}');
    expect(invoices.kind).toBe('invoice');
    expect(invoices.rows[0]).toMatchObject({ name: 'ZZ-0001', known: false });
  });
});

