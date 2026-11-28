import { useState } from 'react';
import { Badge, Icon, InputField, Modal } from '../../components';
import { useT } from '../../profile';
import './plaid.css';

/** Banks offered in the demo: names only, no logos, as a search would list them. */
const BANKS = ['Sparkasse', 'Deutsche Bank', 'Commerzbank', 'Volksbank Raiffeisenbank', 'Postbank', 'HypoVereinsbank'];
/** The accounts the demo bank shows: made up, the last digits only. */
const ACCOUNTS = [
  { key: 'business', digits: '4821' },
  { key: 'savings', digits: '0937' },
];

type Step = 'bank' | 'signin' | 'account' | 'done';

/**
 * Connect a bank through Plaid (decision 229), as a demo of how it would go: pick the bank, sign in on the
 * bank's own page (shown, not built: Agent F never sees the password), pick the account to share, done.
 * Nothing is connected and nothing leaves the browser; every step says Demo.
 */
export function PlaidFlow({ open, onClose, onConnected }: { open: boolean; onClose: () => void; onConnected: (details: { bank: string; account: string }) => void }) {
  const t = useT();
  const [step, setStep] = useState<Step>('bank');
  const [query, setQuery] = useState('');
  const [bank, setBank] = useState<string | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const close = () => {
    setStep('bank');
    setBank(null);
    setAccount(null);
    setQuery('');
    onClose();
  };
  const accountLabel = (key: string) => {
    const a = ACCOUNTS.find((x) => x.key === key)!;
    return t(`plaid.account.${a.key}`, { digits: a.digits });
  };
  const next = () => {
    if (step === 'bank' && bank) setStep('signin');
    else if (step === 'signin') setStep('account');
    else if (step === 'account' && account && bank) setStep('done');
    else if (step === 'done' && bank && account) {
      onConnected({ bank, account: accountLabel(account) });
      close();
    }
  };
  const shown = BANKS.filter((b) => b.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return (
    <Modal
      open={open}
      className="ds-plaid"
      title={t(`plaid.${step}.title`, { bank: bank ?? '' })}
      description={t(`plaid.${step}.lead`, { bank: bank ?? '' })}
      confirmLabel={t(`plaid.${step}.next`, { bank: bank ?? '' })}
      cancelLabel={t('company.cancel')}
      confirmDisabled={(step === 'bank' && !bank) || (step === 'account' && !account)}
      onCancel={close}
      onConfirm={next}
    >
      <ol className="ds-plaid__steps" aria-label={t('plaid.steps')}>
        {(['bank', 'signin', 'account', 'done'] as const).map((s, i) => (
          <li key={s} className={s === step ? 'ds-plaid__step ds-plaid__step--now' : 'ds-plaid__step'} aria-current={s === step ? 'step' : undefined}>
            <span className="ds-plaid__dot" aria-hidden="true">{i + 1}</span>
            {t(`plaid.step.${s}`)}
          </li>
        ))}
      </ol>
      {step === 'bank' && (
        <div className="ds-plaid__body">
          <InputField size="sm" label={t('plaid.bank.search')} value={query} onChange={(e) => setQuery(e.target.value)} iconLeading={<Icon name="search-md" size={16} />} />
          <div className="ds-plaid__list" role="radiogroup" aria-label={t('plaid.bank.title')}>
            {shown.map((b) => (
              <button key={b} type="button" role="radio" aria-checked={bank === b} className="ds-plaid__option" onClick={() => setBank(b)}>
                <span className="ds-plaid__tile" aria-hidden="true">{b.slice(0, 1)}</span>
                {b}
              </button>
            ))}
          </div>
        </div>
      )}
      {step === 'signin' && (
        <div className="ds-plaid__body ds-plaid__signin">
          <span className="ds-plaid__lock" aria-hidden="true"><Icon name="lock-01" size={20} /></span>
          <ul className="ds-plaid__facts">
            <li><Icon name="check" size={14} /> {t('plaid.signin.fact.page', { bank: bank ?? '' })}</li>
            <li><Icon name="check" size={14} /> {t('plaid.signin.fact.password')}</li>
            <li><Icon name="check" size={14} /> {t('plaid.signin.fact.readonly')}</li>
          </ul>
        </div>
      )}
      {step === 'account' && (
        <div className="ds-plaid__list" role="radiogroup" aria-label={t('plaid.account.title')}>
          {ACCOUNTS.map((a) => (
            <button key={a.key} type="button" role="radio" aria-checked={account === a.key} className="ds-plaid__option" onClick={() => setAccount(a.key)}>
              <span className="ds-plaid__tile" aria-hidden="true"><Icon name="bank" size={16} /></span>
              {accountLabel(a.key)}
            </button>
          ))}
        </div>
      )}
      {step === 'done' && (
        <div className="ds-plaid__body ds-plaid__done">
          <span className="ds-plaid__check" aria-hidden="true"><Icon name="check" size={24} /></span>
          <p className="ds-plaid__strong">{bank} · {account ? accountLabel(account) : ''}</p>
        </div>
      )}
      <p className="ds-plaid__demo"><Badge size="sm" color="warning">{t('upload.demo')}</Badge> {t('plaid.demo')}</p>
    </Modal>
  );
}
