import { Button } from '../../components';
import { useT } from '../../profile';

/** Placeholder for the guide's right-hand panel until it is built; replace the file's contents, keep the export. */
export function GuidePanel({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <div className="ds-app__panel">
      <h2 className="ds-app__panel-title">{t('shell.panel.guide')}</h2>
      <p className="ds-app__note">{t('shell.panel.guide.placeholder')}</p>
      <Button hierarchy="link-gray" size="sm" onClick={onClose}>
        {t('shell.panel.close')}
      </Button>
    </div>
  );
}
