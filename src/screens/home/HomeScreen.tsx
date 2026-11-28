import { useEffect } from 'react';
import { ScreenHeader, useApp, useAppData, useOpenCounts, usePermissions, useT } from '../../app';
import { ArrivalScreen } from '../arrival/ArrivalScreen';
import './home.css';

/**
 * Home (decision 145): the overview the books arrived on (the arrival's end state) is home for good, for
 * everyone who reads the books: key figures, what's next, what came over. The managing director keeps the
 * two-line version.
 */
export function HomeScreen() {
  const permissions = usePermissions();
  return permissions.view === 'overview' ? <Overview /> : <ArrivalScreen />;
}

/** The managing director's version: did it work, does anything need me. One line each. */
function Overview() {
  const t = useT();
  const { actions } = useApp();
  const { books } = useAppData();
  const openCounts = useOpenCounts();

  useEffect(() => {
    actions.reachStep(2);
    actions.completeStep(2);
  }, [actions]);

  const balanced = books.summary.balance_check.balanced;
  const needs = openCounts.total === 0 ? t('home.overview.needs.none') : openCounts.total === 1 ? t('home.overview.needs.one') : t('home.overview.needs.some', { count: openCounts.total });

  return (
    <>
    <ScreenHeader title={t('sidebar.section.home')} titleId="ds-home-title" subtitle={t('shell.subtitle.overview')} />
    <section className="ds-home" aria-labelledby="ds-home-title">
      <div className="ds-home__lines">
        <section aria-labelledby="ds-home-worked">
          <h2 id="ds-home-worked" className="ds-home__heading">
            {t('home.overview.title')}
          </h2>
          <p className="ds-home__line">{balanced ? t('home.overview.worked') : t('home.overview.failed')}</p>
        </section>
        <section aria-labelledby="ds-home-needs">
          <h2 id="ds-home-needs" className="ds-home__heading">
            {t('home.overview.needs.title')}
          </h2>
          <p className="ds-home__line">{needs}</p>
        </section>
      </div>
    </section>
    </>
  );
}
