import { Alert } from '../../../components';
import type { LoadKind } from '../../../data/types';
import { useAppData } from '../../../app';
import { useT } from '../../../profile';
import { useDate } from './parts';

/**
 * A failed load of the kinds this list comes from stays visible (F14). It says whether a retry has
 * run, so the person knows the list is complete. Nothing shows when no load of these kinds failed.
 */
export function LoadNotice({ kinds }: { kinds: LoadKind[] }) {
  const t = useT();
  const date = useDate();
  const { books } = useAppData();
  const { loads } = books.summary;
  const failed = loads.filter((load) => load.status === 'failed' && kinds.includes(load.kind));
  if (failed.length === 0) return null;
  return (
    <>
      {failed.map((load) => {
        const retried = loads.some((other) => other.retry_of === load.id && other.status === 'succeeded');
        return (
          <Alert key={load.id} variant={retried ? 'info' : 'error'} title={t(retried ? 'books.load.retried.title' : 'books.load.failed.title', { date: date(load.started_at) })}>
            {t(retried ? 'books.load.retried.description' : 'books.load.failed.description')}
          </Alert>
        );
      })}
    </>
  );
}
