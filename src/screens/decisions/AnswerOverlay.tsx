import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Disclosure, InputField, TextareaField } from '../../components';
import { useAppData } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { checkCountry, checkVatId, decisionEffect, mailInvoices, optionInput, partnerOf, replyBy } from '../../domain';
import type { DecisionGroup, OptionInput } from '../../domain';
import { useProfile, useT } from '../../profile';
import { Effect, EffectLine } from './Effect';
import { combineEffects } from './model';

interface Props {
  group: DecisionGroup;
  /** The open questions the answer is for. */
  scope: string[];
  option: string;
  onClose: () => void;
  /** After the answer was stored or the e-mail sent. */
  onDone: (ids: string[]) => void;
}

/** A country's name in the customer's language, from its code. */
export function useCountryName() {
  const { locale } = useProfile();
  return useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: 'region' });
    return (code: string | null) => {
      if (!code) return '';
      try {
        return names.of(code) ?? code;
      } catch {
        return code;
      }
    };
  }, [locale]);
}

/**
 * The guide's composer, floating over the page (Q7): for an answer that needs a value (a VAT id, a
 * country) or a message to the customer. The question is its prompt, the field is focused, the effect
 * shows before the confirm, and the confirm waits for a value that passes the check. Sending the e-mail
 * is simulated: nothing leaves the machine.
 */
export function AnswerOverlay({ group, scope, option, onClose, onDone }: Props) {
  const t = useT();
  const { books, company } = useAppData();
  const { actions } = useApp();
  const { canSeeContactDetails } = usePermissions();
  const { locale } = useProfile();
  const countryName = useCountryName();
  const decision = books.decisionById.get(scope[0])!;
  const input = optionInput(decision.type, option) as OptionInput;
  const partnerId = partnerOf(books, decision);
  const partner = partnerId ? books.partnerById.get(partnerId) : undefined;
  const partnerName = partner?.name ?? '';
  const fieldRef = useRef<HTMLInputElement>(null);

  const [value, setValue] = useState('');
  const [touched, setTouched] = useState(false);
  const [to, setTo] = useState(canSeeContactDetails ? (partner?.email ?? '') : '');
  const invoiceIds = (partnerId ? (books.invoicesByPartner.get(partnerId) ?? []) : []).map((i) => i.id);
  const listed = mailInvoices(invoiceIds);
  const now = useRef(new Date());
  const [subject, setSubject] = useState(t('guide.mail.malformedVatId.subject', { company }));
  const [body, setBody] = useState(() =>
    t('guide.mail.malformedVatId.body', {
      company,
      partner: partnerName,
      vatId: partner?.vat_id || '–',
      invoices: listed.more > 0 ? t('guide.mail.moreInvoices', { listed: listed.listed.join(', '), more: listed.more }) : listed.listed.join(', '),
      replyBy: new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(replyBy(now.current)),
    }),
  );

  useEffect(() => {
    fieldRef.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const check = input.kind === 'vatId' ? checkVatId(value, partner?.country ?? null) : input.kind === 'country' ? checkCountry(value) : null;
  const valid = input.kind === 'email' ? to.trim() !== '' && subject.trim() !== '' : check?.valid === true;
  const error =
    !touched || check === null || check.valid
      ? undefined
      : check.valid === false && 'problem' in check
        ? t((check as { problem: { key: string; params: Record<string, string | number> } }).problem.key, { ...(check as { problem: { params: Record<string, string | number> } }).problem.params, countryName: countryName(partner?.country ?? null) })
        : t('guide.overlay.country.error');

  const effect = useMemo(() => combineEffects(scope.map((id) => decisionEffect(books, id, option))), [books, scope, option]);

  const confirm = () => {
    if (!valid) return;
    if (input.kind === 'email') {
      actions.askCustomer(scope, { to: to.trim(), subject, body }, group.id);
    } else if (check?.valid) {
      actions.decide(scope, option, group.id, check.value);
    }
    onDone(scope);
  };

  const prompt = t(`guide.overlay.${input.kind === 'email' ? 'email' : input.kind}.prompt`, { partner: partnerName });

  return (
    <div className="ds-overlay" role="dialog" aria-label={t('guide.name')} aria-describedby="ds-overlay-prompt">
      <div className="ds-overlay__head">
        <h2 className="ds-overlay__name">{t('guide.name')}</h2>
        <Button hierarchy="link-gray" size="sm" onClick={onClose}>
          {t('guide.overlay.close')}
        </Button>
      </div>
      <p id="ds-overlay-prompt" className="ds-overlay__prompt">
        {prompt}
      </p>

      {input.kind === 'email' ? (
        <div className="ds-overlay__fields">
          <InputField ref={fieldRef} label={t('guide.overlay.mail.to')} value={to} onChange={(e) => setTo(e.target.value)} />
          <InputField label={t('guide.overlay.mail.subject')} value={subject} onChange={(e) => setSubject(e.target.value)} />
          <TextareaField label={t('guide.overlay.mail.body')} value={body} rows={9} onChange={(e) => setBody(e.target.value)} hintText={t('guide.overlay.mail.simulated')} />
        </div>
      ) : (
        <InputField
          ref={fieldRef}
          label={t(`guide.overlay.${input.kind}.label`)}
          hintText={t(`guide.overlay.${input.kind}.hint`)}
          value={value}
          destructive={error !== undefined}
          errorMessage={error}
          onChange={(e) => {
            setValue(e.target.value);
            setTouched(true);
          }}
          onBlur={() => setTouched(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') confirm();
          }}
        />
      )}

      <div className="ds-overlay__effect">
        <EffectLine effect={effect} />
        <Disclosure label={t('decisions.effect.title')}>
          <Effect effect={effect} headingLevel={3} hideTitle />
        </Disclosure>
      </div>

      <div className="ds-overlay__actions">
        <Button hierarchy="cta" disabled={!valid} onClick={confirm}>
          {t(input.kind === 'email' ? 'guide.overlay.mail.send' : 'guide.overlay.confirm')}
        </Button>
      </div>
    </div>
  );
}
