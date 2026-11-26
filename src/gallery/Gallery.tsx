import { useState } from 'react';
import {
  Alert,
  Amount,
  Breadcrumb,
  Button,
  Checkbox,
  CommandPalette,
  EmptyState,
  Icon,
  Modal,
  Skeleton,
  SlideoutPanel,
  Tabs,
  Timeline,
  Tooltip,
  useCommandPaletteShortcut,
} from '../components';
import type { CommandPaletteGroup } from '../components';
import './gallery.css';

/* The gallery is a review page for Werner, not product UI: its sample text is English and made up. */

const TAB_ITEMS = [
  { key: 'from', label: 'Where from' },
  { key: 'postings', label: 'Postings', count: 3 },
  { key: 'versions', label: 'Versions' },
  { key: 'off', label: 'Disabled', disabled: true },
];

const PALETTE_GROUPS: CommandPaletteGroup[] = [
  {
    key: 'recent',
    heading: 'Recent',
    items: [
      { key: 'a', label: 'INV-DEMO-001', description: 'Invoice · Partner A', meta: <Amount cents={123456} currency="EUR" locale="en-GB" align="start" /> },
      { key: 'b', label: 'Partner B', description: 'Customer', meta: 'Partner' },
    ],
  },
  {
    key: 'accounts',
    heading: 'Accounts',
    items: [{ key: 'c', label: '1200 Receivables', meta: 'Account' }],
  },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="ds-gallery__section">
      <h2 className="ds-gallery__heading">{title}</h2>
      <div className="ds-gallery__row">{children}</div>
    </section>
  );
}

function Variant({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="ds-gallery__variant">
      <span className="ds-gallery__label">{label}</span>
      {children}
    </div>
  );
}

export function Gallery() {
  const [tab, setTab] = useState('from');
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState('from');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteTab, setPaletteTab] = useState('all');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [checked, setChecked] = useState(true);
  const [path, setPath] = useState(4);

  useCommandPaletteShortcut(() => setPaletteOpen((o) => !o));

  const crumbs = ['Open receivables', 'Partner A', 'INV-DEMO-001', 'Row 12, demo file'].slice(0, path).map((label, i) => ({
    key: String(i),
    label,
    onClick: () => setPath(i + 1),
  }));

  const groups = PALETTE_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => i.label.toLowerCase().includes(query.toLowerCase())),
  }));

  return (
    <main className="ds-gallery">
      <h1 className="ds-gallery__title">Component gallery</h1>
      <p className="ds-gallery__intro">New components in each state. Press Ctrl+K or Cmd+K to open the command palette.</p>

      <Section title="Amount">
        <Variant label="Final, de-DE and en-GB">
          <Amount cents={123456789} currency="EUR" locale="de-DE" />
          <Amount cents={123456789} currency="EUR" locale="en-GB" />
        </Variant>
        <Variant label="Negative (credit note), no colour">
          <Amount cents={-4500050} currency="EUR" locale="de-DE" />
        </Variant>
        <Variant label="Opens lineage (button)">
          <Amount cents={123456789} currency="EUR" locale="de-DE" onOpen={() => {}} label="Open receivables" />
        </Variant>
        <Variant label="Provisional">
          <Amount cents={987650} currency="EUR" locale="de-DE" state="provisional" stateLabel="Depends on an open question" onOpen={() => {}} label="Open receivables" />
        </Variant>
        <Variant label="Unknown">
          <Amount cents={null} currency="EUR" locale="de-DE" state="unknown" stateLabel="No value in the data" />
        </Variant>
      </Section>

      <Section title="Tabs">
        <Variant label="Selected, with count, disabled">
          <Tabs items={TAB_ITEMS} value={tab} onChange={setTab} ariaLabel="Lineage views" />
        </Variant>
      </Section>

      <Section title="Breadcrumb">
        <Variant label="Click a step to go back to it">
          <Breadcrumb items={crumbs} ariaLabel="Where this number came from" />
        </Variant>
        <Variant label="Single step">
          <Breadcrumb items={[{ key: 'x', label: 'Open receivables' }]} ariaLabel="Path" />
        </Variant>
      </Section>

      <Section title="Alert">
        <Variant label="Info">
          <Alert variant="info" title="Books arrived">Four loads finished.</Alert>
        </Variant>
        <Variant label="Warning">
          <Alert variant="warning" title="Found while checking">Three invoices have no payment.</Alert>
        </Variant>
        <Variant label="Error, with action">
          <Alert variant="error" title="Load 3 failed" action={<Button hierarchy="secondary" size="sm">See why</Button>}>
            The file could not be read. Load 4 picked up from load 2.
          </Alert>
        </Variant>
        <Variant label="Success">
          <Alert variant="success" title="Signed off">The tax advisor has signed off.</Alert>
        </Variant>
        <Variant label="Title only">
          <Alert title="Nothing to do here" />
        </Variant>
      </Section>

      <Section title="Timeline">
        <Variant label="Done, failed (stays visible), running, waiting">
          <Timeline
            ariaLabel="Loads"
            steps={[
              { key: '1', title: 'Load 1', status: 'done', statusLabel: 'Done', meta: '10:02' },
              { key: '2', title: 'Load 2', status: 'failed', statusLabel: 'Failed', meta: '10:14', description: 'The file could not be read.' },
              { key: '3', title: 'Load 3', status: 'done', statusLabel: 'Done', meta: '10:31' },
              { key: '4', title: 'Load 4', status: 'running', statusLabel: 'Running' },
              { key: '5', title: 'Check', status: 'waiting', statusLabel: 'Waiting' },
            ]}
          />
        </Variant>
      </Section>

      <Section title="Checkbox">
        <Variant label="Unchecked">
          <Checkbox label="Accept" checked={false} onCheckedChange={() => {}} />
        </Variant>
        <Variant label="Interactive, with supporting text">
          <Checkbox label="Accept all 24" supportingText="One cent each" checked={checked} onCheckedChange={setChecked} />
        </Variant>
        <Variant label="Indeterminate">
          <Checkbox label="Select all" indeterminate />
        </Variant>
        <Variant label="Disabled, unchecked and checked">
          <Checkbox label="Disabled" disabled />
          <Checkbox label="Disabled" disabled checked />
        </Variant>
        <Variant label="Small, no label">
          <Checkbox size="sm" ariaLabel="Select row" />
        </Variant>
      </Section>

      <Section title="Tooltip">
        <Variant label="Top (hover or focus)">
          <Tooltip content="Opens the source row">
            <Button hierarchy="secondary">Top</Button>
          </Tooltip>
        </Variant>
        <Variant label="Bottom">
          <Tooltip content="Opens the source row" placement="bottom">
            <Button hierarchy="secondary">Bottom</Button>
          </Tooltip>
        </Variant>
      </Section>

      <Section title="EmptyState">
        <Variant label="With icon and action">
          <EmptyState
            icon={<Icon name="file-search-01" size={24} />}
            title="No invoices found"
            description="Nothing matches the filters. Try loosening one."
            action={<Button hierarchy="secondary">Clear filters</Button>}
          />
        </Variant>
        <Variant label="Title only">
          <EmptyState title="Nothing waiting on you" />
        </Variant>
      </Section>

      <Section title="Skeleton">
        <Variant label="Text, 3 lines">
          <Skeleton lines={3} />
        </Variant>
        <Variant label="Text sizes sm, lg">
          <Skeleton size="sm" />
          <Skeleton size="lg" />
        </Variant>
        <Variant label="Block">
          <Skeleton variant="block" label="Loading" />
        </Variant>
        <Variant label="Circle">
          <Skeleton variant="circle" size="sm" />
        </Variant>
      </Section>

      <Section title="Overlays (click to open)">
        <Button hierarchy="secondary" onClick={() => setPanelOpen(true)}>SlideoutPanel</Button>
        <Button hierarchy="secondary" onClick={() => setPaletteOpen(true)}>CommandPalette</Button>
        <Button hierarchy="secondary" onClick={() => setModalOpen(true)}>Modal</Button>
      </Section>

      <SlideoutPanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        title="INV-DEMO-001"
        closeLabel="Close panel"
        tabs={{ items: TAB_ITEMS, value: panelTab, onChange: setPanelTab, ariaLabel: 'Lineage views' }}
        footer={<Button hierarchy="secondary" onClick={() => setPanelOpen(false)}>Done</Button>}
      >
        <p>Panel content for the “{panelTab}” tab.</p>
      </SlideoutPanel>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        title="Open any number"
        query={query}
        onQueryChange={setQuery}
        placeholder="Search a number, partner or account"
        tabs={{
          items: [
            { key: 'all', label: 'All' },
            { key: 'invoices', label: 'Invoices' },
            { key: 'partners', label: 'Partners' },
          ],
          value: paletteTab,
          onChange: setPaletteTab,
          ariaLabel: 'Result types',
        }}
        groups={groups}
        onSelect={() => setPaletteOpen(false)}
        emptyText="No results"
        hints={[
          { keys: '↑↓', label: 'Move' },
          { keys: '↵', label: 'Select' },
          { keys: 'Esc', label: 'Close' },
        ]}
      />

      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onConfirm={() => {
          setConfirming(true);
          window.setTimeout(() => {
            setConfirming(false);
            setModalOpen(false);
          }, 1200);
        }}
        title="Confirm 12 decisions"
        description="They are recorded under your name."
        confirmLabel="Confirm"
        cancelLabel="Cancel"
        confirming={confirming}
        confirmingLabel="Confirming"
      >
        <Checkbox label="I have read the changes" />
      </Modal>
    </main>
  );
}

export default Gallery;
