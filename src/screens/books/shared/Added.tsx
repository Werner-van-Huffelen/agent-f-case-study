import { useApp } from '../../../app/AppState';
import { Badge } from '../../../components';
import { useT } from '../../../profile';
import type { AddedRecord } from '../../../app/state';
import { uploadDetail } from '../../../domain/upload';

/**
 * Records added from files in the review (decision 177), under the list they belong to. Kept apart from the
 * migrated records: they aren't in the totals, and one read from a PDF or a photo stays marked Demo.
 * Taking one back is in the review's Your changes.
 */
export function AddedRecords({ kind }: { kind: AddedRecord['kind'] }) {
  const t = useT();
  const { state } = useApp();
  const rows = (state.added ?? []).filter((r) => r.kind === kind);
  if (rows.length === 0) return null;
  return (
    <section className="ds-added" aria-labelledby={`ds-added-${kind}`}>
      <h2 id={`ds-added-${kind}`} className="ds-added__title">{t('upload.added.title')}</h2>
      <p className="ds-added__lead">{t('upload.added.description')}</p>
      <ul className="ds-added__rows">
        {rows.map((row) => (
          <li key={row.id} className="ds-added__row">
            <span className="ds-added__name">
              {row.name}
              {row.demo && <Badge size="sm" color="warning">{t('upload.demo')}</Badge>}
            </span>
            <span className="ds-added__detail">{uploadDetail(row.fields, row.name)}</span>
            <span className="ds-added__file">{row.file}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
