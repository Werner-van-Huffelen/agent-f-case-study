import { Button } from '../../components';
import { useT } from '../../profile';
import type { LineageTarget } from '../../app/Navigation';

/** Placeholder for the lineage's right-hand panel until it is built; replace the file's contents, keep the export. */
export function LineagePanel({ target, onClose }: { target: LineageTarget; onClose: () => void }) {
  const t = useT();
  return (
    <div className="ds-app__panel">
      <h2 className="ds-app__panel-title">{t('shell.panel.lineage')}</h2>
      <p className="ds-app__note">{t('shell.panel.lineage.placeholder', { kind: target.kind, id: target.id })}</p>
      <Button hierarchy="link-gray" size="sm" onClick={onClose}>
        {t('shell.panel.close')}
      </Button>
    </div>
  );
}
