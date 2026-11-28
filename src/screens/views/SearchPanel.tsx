import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { AskBox, Badge, Button, Icon } from '../../components';
import { canOpenView, useAppData, useApp, useNavigator, usePermissions, useProfile, useT } from '../../app';
import type { View } from '../../app';
import { VIEW_TITLE_KEYS } from '../../app/titles';
import { readUpload } from '../../domain/upload';
import { FilterControls } from './FilterControls';
import { toCents } from '../../data/money';
import type { UploadRead } from '../../domain/upload';
import type { ViewReply } from './reply';
import { useChatInbox } from './inbox';
import { useViewChat } from './useViewChat';
import { ViewReplyView } from './ViewReplyView';
import '../guide/guide.css';
import './search.css';

/**
 * Search and filter (decision 205): the overlay on every screen but the review. Not a guide but a tool to
 * look things up and to steer the product: a sentence sets a screen's filters ("invoices of Müller Metall
 * from March to June over 10.000 €"), "go to VAT" opens a screen, and a CSV file is read in the browser to
 * show what it holds and what is already in the books. It starts with ready-made searches from the data.
 */

// ---- the conversation, one per customer and role, kept while the app runs --------------------------------

type Entry =
  | { id: number; kind: 'you'; text: string }
  | { id: number; kind: 'view'; reply: ViewReply }
  | { id: number; kind: 'went'; view: View }
  | { id: number; kind: 'upload'; file: string; read: UploadRead | null };

/** An entry without its id, kept per kind (Omit over a union would merge the kinds). */
type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, 'id'> : never) : never;

let nextId = 1;
const logs = new Map<string, Entry[]>();
const listeners = new Set<() => void>();
const EMPTY: Entry[] = [];
const append = (key: string, ...entries: NewEntry[]) => {
  logs.set(key, [...(logs.get(key) ?? []), ...entries.map((e) => ({ ...e, id: nextId++ }) as Entry)]);
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** For tests: every conversation starts empty. */
export function resetSearchSessions(): void {
  logs.clear();
  listeners.forEach((l) => l());
}

/** A file's text: `File.text()` where the browser has it, else a FileReader. */
const readText = (file: File): Promise<string> =>
  typeof file.text === 'function'
    ? file.text()
    : new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });

/** The screens a sentence like "go to VAT" can open. */
const GO_VIEWS: View[] = ['home', 'decisions', 'books', 'bank', 'accounts', 'customers', 'suppliers', 'vat', 'handover'];

export interface SearchPanelProps {
  onClose: () => void;
  closeLabel?: string;
  closeAriaLabel?: string;
}

export function SearchPanel({ onClose, closeLabel, closeAriaLabel }: SearchPanelProps) {
  const t = useT();
  const profile = useProfile();
  const { state } = useApp();
  const permissions = usePermissions();
  const navigator = useNavigator();
  const { books } = useAppData();
  const views = useViewChat();
  const key = `${profile.id}:${state.role ?? ''}`;
  const log = useSyncExternalStore(subscribe, () => logs.get(key) ?? EMPTY);
  const lastRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [log.length]);

  // Ready-made searches, from the data: the customer with the most open, and amounts that make sense here.
  // A ready-made search shows a label and runs a query: "the company with the most open invoices" runs as
  // "open invoices of <that company>", found from the data (Werner, 28 Nov: a name in the label is too specific).
  const presets = useMemo(() => {
    // Counted per partner; a name two partners share (a possible duplicate) would make the search ask "which one?", so the top unique name runs.
    const openCount = new Map<string, number>();
    for (const inv of books.invoices) if (inv.direction === 'receivable' && inv.type === 'invoice' && toCents(inv.payment.open.amount) > 0) openCount.set(inv.partner_id, (openCount.get(inv.partner_id) ?? 0) + 1);
    const nameCount = new Map<string, number>();
    for (const p of books.partners) nameCount.set(p.name, (nameCount.get(p.name) ?? 0) + 1);
    const top = [...openCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => books.partnerById.get(id)?.name)
      .find((name): name is string => name !== undefined && nameCount.get(name) === 1);
    const plain = (key: string, icon: string) => ({ key, icon, label: t(`views.search.preset.${key}`), query: t(`views.search.preset.${key}`) });
    const asked = (key: string, icon: string, params?: Record<string, string>) => ({ key, icon, label: t(`views.search.preset.${key}`, params), query: t(`views.search.preset.${key}.query`, params) });
    const partner = top ? [asked('partner', 'users-01', { name: top })] : [];
    // The searches fit the screen it opens on (decision 244): payments on Bank, customers' invoices on
    // Customers, and so on. Each runs as a sentence the search understands; other screens get the general set.
    switch (navigator.view) {
      case 'books':
        return [plain('open', 'coins-stacked-01'), ...partner, plain('credit', 'coins-swap-01'), plain('supplier', 'truck-01')];
      case 'bank':
        return [plain('unmatched', 'bank'), plain('bankBig', 'coins-stacked-01'), asked('bankOut', 'arrow-up-right'), plain('bankSpring', 'calendar')];
      case 'customers':
        return [...partner, plain('salesOverdue', 'alert-triangle'), plain('salesBig', 'coins-stacked-01'), plain('credit', 'coins-swap-01')];
      case 'suppliers':
        return [plain('supplier', 'truck-01'), plain('supplierBig', 'coins-stacked-01'), plain('supplierOverdue', 'alert-triangle')];
      case 'accounts':
        return [plain('accountsBig', 'coins-stacked-01'), plain('accountsMid', 'list'), asked('account', 'file-02', { name: books.accountById.get('4400')?.name ?? '' })];
      case 'vat':
        return [plain('vatSep', 'calendar'), plain('vatHalf', 'calendar'), plain('vatBig', 'coins-stacked-01')];
      default:
        return [plain('open', 'coins-stacked-01'), ...partner, plain('credit', 'coins-swap-01'), plain('supplier', 'truck-01'), plain('unmatched', 'bank')];
    }
  }, [books, t, navigator.view]);

  /**
   * "Go to VAT", "open the hand-over": a command only when the rest of the sentence is just a screen's name,
   * so "show me all invoices over 10.000 €" or "open sales invoices" stay searches.
   */
  const screenIn = (text: string): View | null => {
    const lower = text.trim().toLocaleLowerCase(profile.locale).replace(/[.!?]+$/, '');
    const verbs = t('views.search.goVerbs').split(',').map((w) => w.trim().toLocaleLowerCase(profile.locale)).filter(Boolean);
    const verb = verbs.find((v) => lower.startsWith(`${v} `));
    if (!verb) return null;
    const rest = lower.slice(verb.length).trim().replace(/^(the|die|den|das|zur|zum)\s+/, '');
    return GO_VIEWS.find((view) => canOpenView(permissions.view, view) && t(VIEW_TITLE_KEYS[view]).toLocaleLowerCase(profile.locale) === rest) ?? null;
  };

  /** "all", "all of them", "all 21", "alle", "beide": a whole answer meaning every one, in the profile's words. */
  const meansAll = (text: string): boolean => {
    const plain = text.trim().toLocaleLowerCase(profile.locale).replace(/[.!?]+$/, '').replace(/\s*\d+\s*/g, ' ').replace(/\s+/g, ' ').trim();
    return t('views.search.allWords').split(',').map((w) => w.trim().toLocaleLowerCase(profile.locale)).includes(plain);
  };

  const send = (said: string) => {
    // A ready-made search (from the list or a chip) runs its query; the thread shows what was picked.
    const preset = presets.find((p) => p.label === said);
    const text = preset?.query ?? said;
    // While a question "which one?" waits, "all of them" (or "all 21", "alle") takes every partner that fits (decision 209).
    const last = log[log.length - 1];
    if (last?.kind === 'view' && last.reply.question && meansAll(text)) {
      append(key, { kind: 'you', text: said }, { kind: 'view', reply: views.chooseAll(last.reply) });
      return;
    }
    const view = screenIn(text);
    if (view) {
      append(key, { kind: 'you', text: said }, { kind: 'went', view });
      navigator.go(view);
      return;
    }
    append(key, { kind: 'you', text: said }, { kind: 'view', reply: views.answer(text) ?? views.nothing(text) });
  };
  useChatInbox(send);

  const attach = async (files: File[]) => {
    for (const file of files) {
      const csv = /\.(csv|txt|json)$/i.test(file.name); // JSON too (decision 212)
      const read = csv ? readUpload(books, file.name, await readText(file)) : null;
      append(key, { kind: 'you', text: t('views.search.attached', { file: file.name }) }, { kind: 'upload', file: file.name, read });
    }
  };

  const listOf = (read: UploadRead): View => (read.kind === 'invoice' ? 'books' : read.kind === 'supplier' ? 'suppliers' : 'customers');

  return (
    <div className="ds-guide ds-guide--overlay ds-search">
      <header className="ds-guide__header">
        <h2 className="ds-guide__name">{t('views.search.title')}</h2>
        <Button hierarchy="link-gray" size="sm" onClick={onClose} aria-label={closeAriaLabel}>
          {closeLabel ?? t('shell.panel.close')}
        </Button>
      </header>
      {/* No disclaimer line under the title (decision 211). */}

      <div className="ds-search__filters-wrap"><FilterControls /></div>
      <div className="ds-guide__conversation" role="log" aria-live="polite" aria-label={t('views.search.log')} aria-relevant="additions">
        {log.length === 0 && (
          <div className="ds-search__start">
            <p className="ds-search__lead">{t('views.search.lead')}</p>
            <ul className="ds-search__presets" aria-label={t('views.search.presets')}>
              {presets.map((p) => (
                <li key={p.key}>
                  <button type="button" className="ds-search__preset" onClick={() => send(p.label)}>
                    <span className="ds-search__preset-icon" aria-hidden="true"><Icon name={p.icon} size={16} /></span>
                    <span className="ds-search__preset-text">{p.label}</span>
                    <Icon name="arrow-right" size={14} />
                  </button>
                </li>
              ))}
            </ul>
            <p className="ds-search__hint">{t('views.search.hint')}</p>
          </div>
        )}
        {log.map((entry, index) => {
          const latest = index === log.length - 1;
          if (entry.kind === 'you') {
            return (
              <p key={entry.id} className="ds-guide__you">
                <span className="ds-guide__you-label">{t('guide.you')}: </span>
                {entry.text}
              </p>
            );
          }
          if (entry.kind === 'view') {
            return (
              <ViewReplyView
                key={entry.id}
                ref={latest ? lastRef : undefined}
                reply={entry.reply}
                latest={latest}
                saved={views.isSaved(entry.reply)}
                onShow={views.show}
                onSave={views.save}
                onChoose={(reply, partnerId, name) => append(key, { kind: 'you', text: name }, { kind: 'view', reply: views.choose(reply, partnerId) })}
                onChooseAll={(reply, label) => append(key, { kind: 'you', text: label }, { kind: 'view', reply: views.chooseAll(reply) })}
              />
            );
          }
          if (entry.kind === 'went') {
            return (
              <p key={entry.id} className="ds-search__note">
                <Icon name="arrow-right" size={14} /> {t('views.search.went', { screen: t(VIEW_TITLE_KEYS[entry.view]) })}
              </p>
            );
          }
          const { read } = entry;
          if (!read) return <p key={entry.id} className="ds-search__note">{t('views.search.upload.notCsv', { file: entry.file })}</p>;
          const known = read.rows.filter((r) => r.known).length;
          const kindLabel = t(read.kind ? `views.search.upload.kind.${read.kind}` : 'views.search.upload.kind.partner');
          return (
            <article key={entry.id} className="ds-search__upload" aria-label={entry.file}>
              <p className="ds-search__upload-head">
                <Icon name="file-02" size={16} /> <strong>{entry.file}</strong>
              </p>
              <p className="ds-review__text">{t('views.search.upload.summary', { count: read.rows.length, kind: kindLabel })}</p>
              <p className="ds-search__upload-badges">
                <Badge size="sm" color="gray">{t('views.search.upload.known', { count: known })}</Badge>
                <Badge size="sm" color="success">{t('views.search.upload.new', { count: read.rows.length - known })}</Badge>
              </p>
              {read.rows.length > 0 && canOpenView(permissions.view, listOf(read)) && (
                <Button hierarchy="secondary" size="sm" onClick={() => navigator.go(listOf(read))}>
                  {t('views.search.upload.open', { screen: t(VIEW_TITLE_KEYS[listOf(read)]) })}
                </Button>
              )}
            </article>
          );
        })}
        <div ref={endRef} />
      </div>

      <div className="ds-guide__ask">
        <AskBox
          label={t('views.search.ask')}
          placeholder={t('views.search.placeholder')}
          sendLabel={t('guide.ask.send')}
          onSend={send}
          suggestions={log.length === 0 ? [] : presets.slice(0, 3).map((p) => ({ key: p.key, label: p.label }))}
          suggestionsLabel={t('views.search.presets')}
          suggestionMode="send"
          onAttach={(files) => void attach(files)}
          attachLabel={t('views.search.attach')}
          accept=".csv,text/csv,.txt,.json,application/json"
        />
      </div>
    </div>
  );
}
