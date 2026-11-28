import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useAppData } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { BANK_METHODS } from '../../app/state';
import type { BankMethod, TaxSettings } from '../../app/state';
import { Amount, Badge, Button, Icon, InputField } from '../../components';
import { formatMoney, toCents } from '../../data/money';
import { bankMovement, checkVatId, filedMonthChanges } from '../../domain';
import { useProfile, useT } from '../../profile';
import './before.css';

type Key = 'bank' | 'vat' | 'opening' | 'tax';
type Status = 'done' | 'open' | 'differs';

/** Reads an amount typed the German or the English way ("24.929.183,08", "24,929,183.08", "24929183.08") into cents; null when it isn't one. */
export function parseCents(text: string): number | null {
  const t = text.replace(/[\s€$]/g, '');
  if (!/^-?[\d.,]+$/.test(t)) return null;
  const comma = t.lastIndexOf(',');
  const dot = t.lastIndexOf('.');
  // One kind of separator followed by exactly three digits is a thousands separator ("1.000", "1,000").
  const onlyOne = (comma === -1) !== (dot === -1);
  if (onlyOne && /^-?\d{1,3}([.,]\d{3})+$/.test(t)) return toCents(t.replace(/[.,]/g, ''));
  const decimal = comma > dot ? ',' : '.';
  const [whole, fraction = ''] = t.split(decimal).length > 2 ? [t, ''] : t.split(decimal);
  const digits = whole.replace(/[.,]/g, '');
  if (fraction.length > 2 || digits === '' || /[.,]/.test(fraction)) return null;
  return toCents(`${digits}.${fraction.padEnd(2, '0')}`);
}

/**
 * Before you hand over (decision 201): four checks a finance lead does before the tax advisor gets the books,
 * beyond answering the questions. The bank balance against the real statement, the VAT of months already
 * filed that the answers change, the opening balances on the cut-off date, and the company's tax settings.
 * They never block the sign-off (#89); each says plainly whether it is done.
 */
export function BeforeHandover() {
  const t = useT();
  const profile = useProfile();
  const { books } = useAppData();
  const { state, actions } = useApp();
  const { canSignOff } = usePermissions();
  const { go } = useNavigator();
  const checks = state.handoverChecks;
  const editable = canSignOff && state.signedOff === null;
  const [open, setOpen] = useState<Key | null>(null);
  const locale = profile.locale;
  const currency = books.baseCurrency;
  const now = () => new Date().toISOString();
  const monthName = (m: string) => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`));
  const cutoff = books.summary.customer.migration_started;
  const cutoffText = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${cutoff}T00:00:00Z`));

  // ---- 1. bank ----
  // The statement's closing minus opening balance against the net of the bank transactions in the books (decision 201).
  const bank = bankMovement(books);
  const day = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
  const plain = (cents: number) => formatMoney(cents, currency, locale).replace(/\s?€|€\s?/, '');
  const [openingText, setOpeningText] = useState(checks.bank ? plain(checks.bank.openingCents) : '');
  const [closingText, setClosingText] = useState(checks.bank ? plain(checks.bank.closingCents) : '');
  const opening = parseCents(openingText);
  const closing = parseCents(closingText);
  const statementMove = checks.bank ? checks.bank.closingCents - checks.bank.openingCents : null;
  // Connect your bank account (decision 204): simulated, like the onboarding's e-mail step. Once connected, the
  // statement's balances are read from the bank (here: the profile's made-up opening balance plus the books' net),
  // marked Demo; typing them in stays as the fallback.
  const connection = state.bankConnection;
  const demoOpening = profile.demo?.bankOpeningBalance;
  const [method, setMethod] = useState<BankMethod | null>(connection?.method ?? null);
  const [bankMode, setBankMode] = useState<'connect' | 'type'>(connection || !demoOpening ? 'type' : 'connect');
  const readBalances = () => {
    if (!bank || !demoOpening) return;
    const openingCents = toCents(demoOpening);
    actions.setHandoverCheck({ bank: { openingCents, closingCents: openingCents + bank.netCents, at: now() } });
  };
  const connect = () => {
    if (!method) return;
    actions.connectBank(method);
    readBalances();
  };
  const bankStatus: Status = !checks.bank || !bank ? 'open' : statementMove === bank.netCents ? 'done' : 'differs';

  // ---- 2. VAT of filed months ----
  // The months the books cover up to the cut-off; by default the one before the migration started is the last filed.
  const months = useMemo(() => {
    const all = [...new Set(books.invoices.map((i) => i.date.slice(0, 7)))].filter((m) => m < cutoff.slice(0, 7)).sort();
    return all;
  }, [books, cutoff]);
  const [filedThrough, setFiledThrough] = useState(checks.vat?.filedThrough ?? months[months.length - 1] ?? cutoff.slice(0, 7));
  const changes = useMemo(() => filedMonthChanges(books, state.decisions, filedThrough), [books, state.decisions, filedThrough]);
  const vatStatus: Status = checks.vat && checks.vat.filedThrough === filedThrough ? 'done' : 'open';

  // ---- 3. opening balances ----
  const openingStatus: Status = checks.opening ? 'done' : 'open';

  // ---- 4. tax settings ----
  const country = locale.split('-')[1] ?? 'DE';
  // Prefilled from the old system's company settings (decision 204), marked Demo; the finance lead confirms or corrects.
  const fromOldSystem = profile.demo?.taxSettings;
  const [tax, setTax] = useState<TaxSettings>(checks.tax ?? fromOldSystem ?? { vatId: '', taxNumber: '', filing: 'monthly', basis: 'invoice' });
  const prefilled = !checks.tax && fromOldSystem !== undefined;
  const vatCheck = tax.vatId.trim() === '' ? null : checkVatId(tax.vatId, country);
  const taxValid = vatCheck !== null && vatCheck.valid && tax.taxNumber.trim().length >= 5;
  const taxStatus: Status = checks.tax ? 'done' : 'open';

  const done = [bankStatus, vatStatus, openingStatus, taxStatus].filter((s) => s === 'done').length;

  const rows: { key: Key; status: Status; title: string; line: string; body: ReactNode }[] = [
    {
      key: 'bank',
      status: bankStatus,
      title: t('handover.before.bank.title'),
      line:
        bankStatus === 'open'
          ? t(connection ? 'handover.before.bank.open.connected' : bankMode === 'connect' ? 'handover.before.bank.open.connect' : 'handover.before.bank.open')
          : bankStatus === 'done'
            ? t('handover.before.bank.done')
            : t('handover.before.bank.differs', { amount: formatMoney(Math.abs((statementMove ?? 0) - (bank?.netCents ?? 0)), currency, locale) }),
      body: bank && (
        <>
          <dl className="ds-before__facts">
            <div><dt>{t('handover.before.bank.books', { from: day(bank.from), to: day(bank.to), count: bank.count })}</dt><dd><Amount cents={bank.netCents} currency={currency} locale={locale} align="end" /></dd></div>
            {connection && checks.bank && (
              <>
                <div><dt>{t('handover.before.bank.read.opening', { date: day(bank.from) })}</dt><dd><Amount cents={checks.bank.openingCents} currency={currency} locale={locale} align="end" /></dd></div>
                <div><dt>{t('handover.before.bank.read.closing', { date: day(bank.to) })}</dt><dd><Amount cents={checks.bank.closingCents} currency={currency} locale={locale} align="end" /></dd></div>
              </>
            )}
          </dl>
          {connection && (
            <p className="ds-before__demo">
              <Badge size="sm" color="gray">{t('handover.before.demo')}</Badge>
              {t(checks.bank ? 'handover.before.bank.connected' : 'handover.before.bank.connected.unread', { method: t(`handover.before.bank.method.${connection.method}`) })}
              {editable && <Button hierarchy="link-gray" size="sm" onClick={() => { actions.connectBank(null); setBankMode('type'); }}>{t('handover.before.bank.disconnect')}</Button>}
            </p>
          )}
          {/* Connected in the onboarding (decision 217): the balances are one click away, not a second connection. */}
          {editable && connection && !checks.bank && demoOpening && (
            <div className="ds-before__buttons">
              <Button hierarchy="secondary" size="sm" onClick={readBalances}>{t('handover.before.bank.read')}</Button>
            </div>
          )}
          {editable && !connection && bankMode === 'connect' && (
            <>
              <div className="ds-before__methods" role="radiogroup" aria-label={t('handover.before.bank.connect.title')}>
                {BANK_METHODS.map((key) => (
                  <button key={key} type="button" role="radio" aria-checked={method === key} className="ds-before__method" onClick={() => setMethod(key)}>
                    <span className="ds-before__method-icon" aria-hidden="true"><Icon name={key === 'file' ? 'file-02' : 'bank'} size={16} /></span>
                    <span className="ds-before__text">
                      <span className="ds-before__row-title">{t(`handover.before.bank.method.${key}`)}</span>
                      <span className="ds-before__line">{t(`handover.before.bank.method.${key}.note`)}</span>
                    </span>
                    <span className="ds-before__radio" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <p className="ds-before__note"><Icon name="lock-01" size={14} /> {t('handover.before.bank.trust')}</p>
              <div className="ds-before__buttons">
                <Button hierarchy="secondary" size="sm" disabled={method === null} onClick={connect}>{t('handover.before.bank.connect')}</Button>
                <Button hierarchy="link-gray" size="sm" onClick={() => setBankMode('type')}>{t('handover.before.bank.typeInstead')}</Button>
              </div>
              <p className="ds-before__note">{t('handover.before.bank.demoNote')}</p>
            </>
          )}
          {editable && !connection && bankMode === 'type' && (
            <>
              <div className="ds-before__form">
                <InputField size="sm" label={t('handover.before.bank.opening', { date: day(bank.from) })} value={openingText} onChange={(e) => setOpeningText(e.target.value)} hintText={openingText !== '' && opening === null ? t('handover.before.bank.invalid') : undefined} />
                <InputField size="sm" label={t('handover.before.bank.closing', { date: day(bank.to) })} value={closingText} onChange={(e) => setClosingText(e.target.value)} hintText={closingText !== '' && closing === null ? t('handover.before.bank.invalid') : undefined} />
                <Button hierarchy="secondary" size="sm" disabled={opening === null || closing === null} onClick={() => { actions.setHandoverCheck({ bank: { openingCents: opening!, closingCents: closing!, at: now() } }); setOpen(null); }}>
                  {t('handover.before.bank.save')}
                </Button>
              </div>
              {demoOpening && <Button hierarchy="link-gray" size="sm" onClick={() => setBankMode('connect')}>{t('handover.before.bank.connectInstead')}</Button>}
            </>
          )}
        </>
      ),
    },
    {
      key: 'vat',
      status: vatStatus,
      title: t('handover.before.vat.title'),
      line: changes.length === 0 ? t('handover.before.vat.none', { month: monthName(filedThrough) }) : t(changes.length === 1 ? 'handover.before.vat.some.one' : 'handover.before.vat.some', { count: changes.length, month: monthName(filedThrough) }),
      body: (
        <>
          {editable && (
            <label className="ds-before__select">
              <span>{t('handover.before.vat.filed')}</span>
              <select value={filedThrough} onChange={(e) => setFiledThrough(e.target.value)}>
                {months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
              </select>
            </label>
          )}
          {changes.length > 0 && (
            <table className="ds-before__table">
              <thead><tr><th scope="col">{t('handover.before.vat.col.month')}</th><th scope="col">{t('handover.before.vat.col.answers')}</th><th scope="col">{t('handover.before.vat.col.change')}</th></tr></thead>
              <tbody>
                {changes.map((c) => (
                  <tr key={c.month}>
                    <th scope="row">{monthName(c.month)}</th>
                    <td>{c.answers}</td>
                    <td>{c.cents === null ? t('handover.before.vat.treatment') : <Amount cents={c.cents} currency={currency} locale={locale} align="end" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {changes.length > 0 && <p className="ds-before__note">{t('handover.before.vat.hint')}</p>}
          {editable && (
            <Button hierarchy="secondary" size="sm" onClick={() => { actions.setHandoverCheck({ vat: { filedThrough, at: now() } }); setOpen(null); }}>
              {t('handover.before.vat.save')}
            </Button>
          )}
        </>
      ),
    },
    {
      key: 'opening',
      status: openingStatus,
      title: t('handover.before.opening.title'),
      line: openingStatus === 'done' ? t('handover.before.opening.done', { date: cutoffText }) : t('handover.before.opening.open', { date: cutoffText, count: books.accounts.length }),
      body: (
        <div className="ds-before__buttons">
          <Button hierarchy="link-color" size="sm" onClick={() => go('accounts')}>{t('handover.before.opening.look')}</Button>
          {editable && !checks.opening && (
            <Button hierarchy="secondary" size="sm" onClick={() => { actions.setHandoverCheck({ opening: { at: now() } }); setOpen(null); }}>
              {t('handover.before.opening.save')}
            </Button>
          )}
        </div>
      ),
    },
    {
      key: 'tax',
      status: taxStatus,
      title: t('handover.before.tax.title'),
      line: checks.tax
        ? t('handover.before.tax.done', { vatId: checks.tax.vatId, filing: t(`handover.before.tax.filing.${checks.tax.filing}`), basis: t(`handover.before.tax.basis.${checks.tax.basis}`) })
        : t('handover.before.tax.open'),
      body: editable && (
        <div className="ds-before__form ds-before__form--stack">
          {prefilled && (
            <p className="ds-before__demo">
              <Badge size="sm" color="gray">{t('handover.before.demo')}</Badge>
              {t('handover.before.tax.prefilled')}
            </p>
          )}
          <InputField size="sm" label={t('handover.before.tax.vatId')} value={tax.vatId} onChange={(e) => setTax({ ...tax, vatId: e.target.value })} hintText={vatCheck && !vatCheck.valid ? t(vatCheck.problem.key, { ...vatCheck.problem.params, countryName: new Intl.DisplayNames([locale], { type: 'region' }).of(country) ?? country }) : undefined} />
          <InputField size="sm" label={t('handover.before.tax.taxNumber')} value={tax.taxNumber} onChange={(e) => setTax({ ...tax, taxNumber: e.target.value })} />
          <Choice label={t('handover.before.tax.filing')} value={tax.filing} options={(['monthly', 'quarterly'] as const).map((k) => ({ key: k, label: t(`handover.before.tax.filing.${k}`) }))} onChange={(filing) => setTax({ ...tax, filing: filing as TaxSettings['filing'] })} />
          <Choice label={t('handover.before.tax.basis')} value={tax.basis} options={(['invoice', 'payment'] as const).map((k) => ({ key: k, label: t(`handover.before.tax.basis.${k}`) }))} onChange={(basis) => setTax({ ...tax, basis: basis as TaxSettings['basis'] })} />
          <Button hierarchy="secondary" size="sm" disabled={!taxValid} onClick={() => { actions.setHandoverCheck({ tax: { ...tax, vatId: vatCheck && vatCheck.valid ? vatCheck.value : tax.vatId, taxNumber: tax.taxNumber.trim() } }); setOpen(null); }}>
            {t(prefilled ? 'handover.before.tax.confirm' : 'handover.before.tax.save')}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <section className="ds-handover__card ds-before" aria-labelledby="ds-before-title">
      <div className="ds-before__head">
        <h2 id="ds-before-title" className="ds-handover__card-title">{t('handover.before.title')}</h2>
        <span className="ds-before__count">{t('handover.before.count', { done, total: rows.length })}</span>
      </div>
      <ul className="ds-before__rows">
        {rows.map((row) => (
          <li key={row.key} className="ds-before__row">
            <button type="button" className="ds-before__toggle" aria-expanded={open === row.key} onClick={() => setOpen(open === row.key ? null : row.key)}>
              {/* Closed, a row is its title and status (less text, decision 134); open, it explains and asks. */}
              <span className="ds-before__text">
                <span className="ds-before__row-title">{row.title}</span>
              </span>
              <Badge type="pill-color" size="sm" color={row.status === 'done' ? 'success' : 'warning'}>{t(`handover.before.status.${row.status}`)}</Badge>
              <Icon name={open === row.key ? 'chevron-up' : 'chevron-down'} size={16} />
            </button>
            {open === row.key && (
              <div className="ds-before__body">
                <p className="ds-before__line">{row.line}</p>
                {row.body}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One choice as a row of pills, the onboarding's chips. */
function Choice({ label, value, options, onChange }: { label: string; value: string; options: { key: string; label: string }[]; onChange: (key: string) => void }) {
  return (
    <div className="ds-before__choice" role="radiogroup" aria-label={label}>
      <span className="ds-before__label">{label}</span>
      <div className="ds-company__chips">
        {options.map((o) => (
          <button key={o.key} type="button" role="radio" aria-checked={o.key === value} className={o.key === value ? 'ds-chip ds-chip--on' : 'ds-chip'} onClick={() => onChange(o.key)}>
            {o.key === value && <Icon name="check" size={14} />}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
