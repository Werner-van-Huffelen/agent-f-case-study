import { useAppData, useNavigator, useT } from '../../app';
import { hasString } from '../../app/titles';
import { Amount, Badge, Button, EmptyState } from '../../components';
import { useProfile } from '../../profile';
import { roleNameOf } from './roles';
import { useQuickCheck } from './answers';

/**
 * "Found while checking" (F5): the findings from the domain, each with its amounts and a link, and
 * after them the corrections the finance lead made in the quick check, which are findings for the tax
 * advisor (they change nothing).
 */
export function Findings() {
  const t = useT();
  const profile = useProfile();
  const { findings } = useAppData();
  const { go, openPanel } = useNavigator();
  const answers = useQuickCheck();
  const corrections = Object.entries(answers).flatMap(([item, answer]) => (answer.status === 'corrected' ? [{ item, ...answer }] : []));

  return (
    <section className="ds-home__section" aria-labelledby="ds-home-findings">
      <h2 id="ds-home-findings" className="ds-home__heading">
        {t('home.findings.title')}
      </h2>
      <p className="ds-home__note">{t('home.findings.description')}</p>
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
            return (
              <li key={finding.id} className="ds-home__finding" data-finding={finding.kind}>
                <div className="ds-home__finding-head">
                  <h3 className="ds-home__finding-title">{t(finding.titleKey, finding.params)}</h3>
                  <Badge size="sm" color="gray">
                    {t('home.findings.count', { count: finding.count })}
                  </Badge>
                </div>
                <p className="ds-home__finding-why">
                  {[t(finding.whyKey, finding.params), ...details.map((key) => t(key, finding.params))].join(' ')}
                </p>
                <dl className="ds-home__amounts">
                  {finding.amounts.map((amount, index) => (
                    <div key={`${amount.key}-${amount.currency}-${index}`} className="ds-home__amount">
                      <dt>{t(amount.key)}</dt>
                      <dd>
                        <Amount
                          cents={amount.cents}
                          currency={amount.currency}
                          locale={profile.locale}
                          label={t(amount.key)}
                          onOpen={() => openPanel({ type: 'lineage', target: { kind: 'finding', id: finding.id } })}
                        />
                      </dd>
                    </div>
                  ))}
                </dl>
                <div>
                  <Button hierarchy="link-color" size="sm" onClick={() => go(toDecisions ? 'decisions' : 'books')}>
                    {toDecisions ? t('home.findings.link.decisions') : t('home.findings.link.books')}
                  </Button>
                </div>
              </li>
            );
          })}
          {corrections.map((correction) => (
            <li key={correction.item} className="ds-home__finding" data-finding="correction">
              <h3 className="ds-home__finding-title">{t('home.correction.title', { role: roleNameOf(profile, t, correction.by) })}</h3>
              <p className="ds-home__finding-why">{t('home.correction.why', { role: roleNameOf(profile, t, correction.by), note: correction.note })}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
