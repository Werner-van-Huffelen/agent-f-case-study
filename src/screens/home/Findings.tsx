import { useState } from 'react';
import { useApp, useAppData, useNavigator, usePermissions, useT } from '../../app';
import { hasString } from '../../app/titles';
import { Amount, Badge, Button, Disclosure, EmptyState, Icon, TextareaField } from '../../components';
import type { Finding } from '../../domain';
import { useProfile } from '../../profile';
import { roleNameOf } from './roles';
import { useQuickCheck } from './answers';

/**
 * What the finance lead does with a finding (decision 157): "Got it" marks it read; a note goes to the tax
 * advisor with the hand-over. Read findings can be taken back until sign-off. Readers only see the note.
 */
function FindingActions({ id }: { id: string }) {
  const t = useT();
  const { state, actions } = useApp();
  const { canDecide } = usePermissions();
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');
  const read = state.findingsRead[id];
  const locked = state.signedOff !== null;

  if (read) {
    return (
      <div className="ds-home__finding-actions">
        {read.note && <p className="ds-home__finding-note">{t('home.findings.note.saved', { note: read.note })}</p>}
        {canDecide && !locked && (
          <Button hierarchy="link-gray" size="sm" onClick={() => actions.unreadFinding(id)}>{t('home.findings.unread')}</Button>
        )}
      </div>
    );
  }
  if (!canDecide || locked) return null;
  if (writing) {
    return (
      <div className="ds-home__finding-actions ds-home__finding-actions--note">
        <TextareaField label={t('home.findings.note.label')} value={note} onChange={(e) => setNote(e.target.value)} hintText={t('home.findings.note.hint')} />
        <div className="ds-home__finding-buttons">
          <Button hierarchy="primary" size="sm" disabled={note.trim() === ''} onClick={() => actions.readFinding(id, note)}>{t('home.findings.note.save')}</Button>
          <Button hierarchy="link-gray" size="sm" onClick={() => setWriting(false)}>{t('company.cancel')}</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="ds-home__finding-buttons">
      <Button hierarchy="secondary" size="sm" onClick={() => actions.readFinding(id)}>{t('home.findings.gotIt')}</Button>
      <Button hierarchy="link-gray" size="sm" onClick={() => setWriting(true)}>{t('home.findings.note.add')}</Button>
    </div>
  );
}

/** The amount a finding's line shows: the one that says how much is at stake. The others wait in the details. */
const HEADLINE_AMOUNTS = ['finding.amount.overpaid', 'finding.amount.transactions', 'finding.amount.creditNotesLeftOut'];

/**
 * "Found while checking" (F5): one line per finding, its title and its main amount; why, the other
 * amounts and the way to look at it open on demand. After them come the corrections the finance lead
 * made in the quick check, which are findings for the tax advisor (they change nothing).
 */
export function Findings() {
  const t = useT();
  const profile = useProfile();
  const { findings } = useAppData();
  const { go, openPanel } = useNavigator();
  const answers = useQuickCheck();
  const { state } = useApp();
  const corrections = Object.entries(answers).flatMap(([item, answer]) => (answer.status === 'corrected' ? [{ item, ...answer }] : []));

  const amountOf = (finding: Finding, key: string, cents: number, currency: string, index: number) => (
    <Amount
      key={`${key}-${currency}-${index}`}
      cents={cents}
      currency={currency}
      locale={profile.locale}
      align="end"
      label={t(key)}
      onOpen={() => openPanel({ type: 'lineage', target: { kind: 'finding', id: finding.id } })}
    />
  );

  return (
    <section className="ds-home__section" aria-labelledby="ds-home-findings">
      <h2 id="ds-home-findings" className="ds-home__heading">
        {t('home.findings.title')}
      </h2>
      {findings.length === 0 && corrections.length === 0 ? (
        <EmptyState title={t('home.findings.empty.title')} description={t('home.findings.empty.description')} />
      ) : (
        <ul className="ds-home__findings">
          {findings.map((finding) => {
            // A cause or a reported-by detail, when the profile has words for it.
            const details = ['cause', 'reported']
              .map((name) => (name in finding.params ? `finding.${finding.kind}.${name}.${finding.params[name]}` : ''))
              .filter((key) => key && hasString(profile, key));
            const toDecisions = finding.decisionIds.length > 0;
            const title = t(finding.titleKey, finding.params);
            const headline = finding.amounts.findIndex((amount) => HEADLINE_AMOUNTS.includes(amount.key));
            const shown = headline === -1 ? undefined : finding.amounts[headline];
            return (
              <li key={finding.id} className="ds-home__finding" data-finding={finding.kind}>
                <Disclosure
                  label={title}
                  aside={
                    <span className="ds-home__finding-aside">
                      {state.findingsRead[finding.id] ? (
                        <Badge size="sm" color="success" icon="icon-leading" iconElement={<Icon name="check" size={12} />}>{t('home.findings.read')}</Badge>
                      ) : (
                        <Badge size="sm" color="warning" icon="only" iconElement={<Icon name="alert-triangle" size={12} />} />
                      )}
                      {shown && amountOf(finding, shown.key, shown.cents, shown.currency, headline)}
                    </span>
                  }
                >
                  <div className="ds-home__finding-details">
                    {[t(finding.whyKey, finding.params), ...details.map((key) => t(key, finding.params))].map((sentence) => (
                      <p key={sentence} className="ds-home__finding-why">
                        {sentence}
                      </p>
                    ))}
                    <dl className="ds-home__amounts">
                      {finding.amounts.map((amount, index) => (
                        <div key={`${amount.key}-${amount.currency}-${index}`} className="ds-home__amount">
                          <dt>{t(amount.key)}</dt>
                          <dd>{amountOf(finding, amount.key, amount.cents, amount.currency, index)}</dd>
                        </div>
                      ))}
                    </dl>
                    <div>
                      <Button hierarchy="link-color" size="sm" onClick={() => go(toDecisions ? 'decisions' : 'books')}>
                        {toDecisions ? t('home.findings.link.decisions') : t('home.findings.link.books')}
                      </Button>
                    </div>
                    <FindingActions id={finding.id} />
                  </div>
                </Disclosure>
              </li>
            );
          })}
          {corrections.map((correction) => (
            <li key={correction.item} className="ds-home__finding" data-finding="correction">
              <p className="ds-home__finding-title">{t('home.correction.title', { role: roleNameOf(profile, t, correction.by), note: correction.note })}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
