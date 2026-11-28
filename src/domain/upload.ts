// Reading a file attached in the review's chatbox (decisions 177, 212). A CSV or JSON file is read for real, in the browser:
// what it holds (customers, suppliers or invoices) is worked out from its column names, in English or
// German, and each row becomes a record to add. Nothing is sent anywhere. Rows that are already in the
// books (the same partner by the shared name rule, the same invoice number) are marked, never added twice.
import type { Books } from './books';
import { legalForm, looseName } from './guide/candidates';

export type UploadKind = 'customer' | 'supplier' | 'invoice';

export interface UploadRow {
  /** The name or invoice number shown in lists. */
  name: string;
  /** The fields as read, by the file's own column names. */
  fields: Record<string, string>;
  /** Already in the books: not added again. */
  known: boolean;
}

export interface UploadRead {
  /** What the columns say the file holds; null when it can't tell customers from suppliers. */
  kind: UploadKind | null;
  /** Partners whose kind the file doesn't say: customers or suppliers, the person picks. */
  partners: boolean;
  columns: string[];
  rows: UploadRow[];
}

/** Splits CSV text into rows of cells: `;` or `,` (whichever the header uses more), quotes respected. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

const has = (columns: string[], words: string[]) => columns.findIndex((c) => words.some((w) => c.includes(w)));
const NAME = ['name', 'firma', 'company', 'kunde', 'lieferant', 'partner'];
const PARTNER_DETAIL = ['vat', 'ust', 'iban', 'country', 'land', 'email', 'e-mail', 'mail', 'ort', 'city'];
const NUMBER = ['invoice', 'rechnung', 'nummer', 'number', 'beleg'];
const AMOUNT = ['gross', 'brutto', 'amount', 'betrag', 'net', 'netto', 'total', 'summe'];
const TYPE = ['type', 'typ', 'art', 'rolle', 'role'];

/**
 * A JSON file as rows of cells, like a CSV (decision 212): an array of objects, or an object holding one
 * (`{ "suppliers": [...] }`). The columns are the keys of the objects, in the order first seen; values that
 * are objects or lists are left out. Anything else gives no rows.
 */
export function parseJson(text: string): string[][] {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return [];
  }
  const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const list = Array.isArray(data) ? data : isObject(data) ? Object.values(data).find((v) => Array.isArray(v) && v.some(isObject)) : undefined;
  const rows = Array.isArray(list) ? list.filter(isObject) : [];
  if (rows.length === 0) return [];
  const header: string[] = [];
  for (const row of rows) for (const [key, value] of Object.entries(row)) if (!header.includes(key) && (value === null || typeof value !== 'object')) header.push(key);
  return [header, ...rows.map((row) => header.map((key) => (row[key] === null || row[key] === undefined ? '' : String(row[key]))))];
}

/** Whether a file is read as JSON: by its name, else by how its text starts. */
export const isJson = (fileName: string, text: string): boolean => fileName.toLocaleLowerCase().endsWith('.json') || /^\uFEFF?\s*[[{]/.test(text);

/** What a CSV or JSON file holds and its rows, checked against the books. `fileName` helps tell customers from suppliers. */
export function readUpload(books: Books, fileName: string, text: string): UploadRead {
  const [header = [], ...body] = isJson(fileName, text) ? parseJson(text) : parseCsv(text);
  const columns = header.map((c) => c.toLocaleLowerCase());
  const nameAt = has(columns, NAME);
  const numberAt = has(columns, NUMBER);
  const amountAt = has(columns, AMOUNT);
  const detailAt = has(columns, PARTNER_DETAIL);
  const typeAt = has(columns, TYPE);
  const fields = (cells: string[]) => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']));

  if (numberAt >= 0 && amountAt >= 0) {
    const numbers = new Set(books.invoices.map((i) => i.id.toLocaleLowerCase()));
    return {
      kind: 'invoice',
      partners: false,
      columns: header,
      rows: body.map((cells) => ({ name: cells[numberAt] ?? '', fields: fields(cells), known: numbers.has((cells[numberAt] ?? '').toLocaleLowerCase()) })),
    };
  }
  if (nameAt >= 0 && (detailAt >= 0 || typeAt >= 0)) {
    const file = fileName.toLocaleLowerCase();
    const typeOf = (cells: string[]): UploadKind | null => {
      const value = typeAt >= 0 ? (cells[typeAt] ?? '').toLocaleLowerCase() : '';
      if (/liefer|supplier|vendor|kreditor/.test(value)) return 'supplier';
      if (/kund|customer|client|debitor/.test(value)) return 'customer';
      if (/liefer|supplier|vendor|kreditor/.test(file)) return 'supplier';
      if (/kund|customer|client|debitor/.test(file)) return 'customer';
      return null;
    };
    const kinds = new Set(body.map(typeOf));
    const kind = kinds.size === 1 ? [...kinds][0] : null;
    const known = (name: string) => {
      const loose = looseName(name);
      const form = legalForm(name);
      return books.partners.some((p) => looseName(p.name) === loose && (form === null || legalForm(p.name) === null || legalForm(p.name) === form));
    };
    return {
      kind,
      partners: true,
      columns: header,
      rows: body.map((cells) => ({ name: cells[nameAt] ?? '', fields: fields(cells), known: known(cells[nameAt] ?? '') })),
    };
  }
  return { kind: null, partners: false, columns: header, rows: [] };
}

const EMAIL = /\S+@\S+\.\S+/;
const IBAN = /^[A-Z]{2}\d{2}[A-Z0-9 ]{10,30}$/i;

/**
 * A row's short summary for lists: up to three of its values, never an e-mail address or an IBAN. Those stay
 * out of view the way the migrated records keep them masked (F12); they are still kept with the record.
 */
export function uploadDetail(fields: Record<string, string>, name: string): string {
  return Object.values(fields)
    .filter((v) => v !== '' && v !== name && !EMAIL.test(v) && !IBAN.test(v.replace(/\s/g, '')))
    .slice(0, 3)
    .join(' · ');
}
