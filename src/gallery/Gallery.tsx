import { useState } from 'react';
import { SIGNAL_PAIRS, contrastOf } from './contrast';
import {
  Alert,
  AppShell,
  AskBox,
  FigureCard,
  PageHeader,
  ProgressBar,
  StepList,
  Amount,
  Avatar,
  AvatarLabelGroup,
  Badge,
  Breadcrumb,
  Button,
  ButtonGroup,
  Calendar,
  ChartMini,
  Checkbox,
  CommandPalette,
  EmptyState,
  HeaderNavigation,
  Icon,
  InputField,
  MetricItem,
  Modal,
  NavAccountCard,
  NavFeaturedCard,
  NavItemBase,
  Pagination,
  TableFooter,
  PieChart,
  Select,
  Skeleton,
  SidebarNavigation,
  SlideoutPanel,
  Table,
  Tabs,
  TextareaField,
  Timeline,
  Toggle,
  Tooltip,
  useCommandPaletteShortcut,
} from '../components';
import type { CommandPaletteGroup, TableColumn, TableSortDirection } from '../components';
// Not re-exported from the components index yet, so imported from their folders.
import { Tag } from '../components/Tag';
import { RadioGroup } from '../components/Radio';
import { DatePicker } from '../components/DatePicker';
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

const CATEGORIES = [
  { id: 'foundations', title: 'Foundations' },
  { id: 'actions', title: 'Actions' },
  { id: 'navigation', title: 'Navigation' },
  { id: 'data-display', title: 'Data display' },
  { id: 'forms', title: 'Forms' },
  { id: 'people', title: 'People' },
  { id: 'feedback', title: 'Feedback' },
  { id: 'overlays', title: 'Overlays' },
  { id: 'structure', title: 'Structure' },
  { id: 'product', title: 'Product patterns' },
  { id: 'money', title: 'Amount' },
];

// Agent F's palette (from agent-f.ai, via src/styles/theme.css), then the customer's accent from the
// profile, then the neutrals and signal colours every component uses.
const COLOUR_GROUPS: { title: string; roles: string[] }[] = [
  { title: 'Agent F palette', roles: ['canvas', 'surface', 'primary', 'graphite', 'dark-brown', 'cream', 'sand', 'tan', 'coral', 'coral-hover', 'mint', 'baby-blue'] },
  { title: "Customer accent (from the profile)", roles: ['brand', 'brand-dark', 'brand-light'] },
  { title: 'Neutrals', roles: ['neutral-950', 'neutral-300', 'neutral-200', 'neutral-100', 'neutral-50'] },
  { title: 'Signal colours', roles: ['success', 'warning', 'error', 'info'] },
];

const TYPE_SCALE = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl'];

const ICON_SAMPLES = [
  'home-01', 'users-01', 'file-05', 'folder', 'search-lg', 'check-circle', 'alert-triangle', 'info-circle',
  'bell-01', 'settings-01', 'lock-01', 'eye', 'eye-off', 'calendar', 'bank', 'coins-01',
  'upload-01', 'download-01', 'plus', 'x-close', 'arrow-right', 'chevron-down', 'clock', 'help-circle',
];

const SIDEBAR_ITEMS = [
  { key: 'home', label: 'Home', icon: <Icon name="home-01" size={20} /> },
  { key: 'decisions', label: 'Decisions', icon: <Icon name="check-circle" size={20} />, badge: 11 },
  { key: 'found', label: 'Found while checking', icon: <Icon name="search-lg" size={20} />, badge: 2 },
  { key: 'books', label: 'Books', icon: <Icon name="folder" size={20} /> },
  { key: 'hand', label: 'Hand over', icon: <Icon name="users-01" size={20} /> },
];

interface DemoInvoice {
  key: string;
  name: string;
  detail: string;
  status: 'paid' | 'open' | 'unknown';
  cents: number;
}

const INVOICES: DemoInvoice[] = [
  { key: '1', name: 'INV-DEMO-001', detail: 'Partner A · due 5 Jan', status: 'paid', cents: 123456 },
  { key: '2', name: 'INV-DEMO-002', detail: 'Partner B · due 12 Jan', status: 'open', cents: 98765 },
  { key: '3', name: 'INV-DEMO-003', detail: 'Partner C · due 19 Jan', status: 'unknown', cents: 4500 },
  { key: '4', name: 'INV-DEMO-004', detail: 'Partner A · due 26 Jan', status: 'open', cents: 250000 },
];

const STATUS_BADGE: Record<DemoInvoice['status'], { color: 'success' | 'gray' | 'warning'; label: string }> = {
  paid: { color: 'success', label: 'Paid' },
  open: { color: 'gray', label: 'No payment found yet' },
  unknown: { color: 'warning', label: 'Unknown' },
};

function Category({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div className="ds-gallery__category" id={id}>
      <h2 className="ds-gallery__category-title">{title}</h2>
      {children}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="ds-gallery__section">
      <h3 className="ds-gallery__heading">{title}</h3>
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
  const [group, setGroup] = useState('all');
  const [sortKey, setSortKey] = useState('name');
  const [sortDir, setSortDir] = useState<TableSortDirection>('asc');
  const [page, setPage] = useState(2);
  const [navKey, setNavKey] = useState('decisions');
  const [selectValue, setSelectValue] = useState('');
  const [radio, setRadio] = useState('accept');
  const [toggleOn, setToggleOn] = useState(true);
  const [date, setDate] = useState<Date | null>(null);
  const [tags, setTags] = useState(['Tax', 'Customers']);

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

  const sortedInvoices = [...INVOICES].sort((a, b) => {
    const av = sortKey === 'amount' ? a.cents : a.name;
    const bv = sortKey === 'amount' ? b.cents : b.name;
    const cmp = av < bv ? -1 : av > bv ? 1 : 0;
    return sortDir === 'desc' ? -cmp : cmp;
  });

  const columns: TableColumn[] = [
    {
      key: 'name',
      label: 'Invoice',
      sortable: true,
      sortDirection: sortKey === 'name' ? sortDir : 'selector',
      render: (_v, row) => (
        <div className="ds-gallery__two-line">
          <strong>{String(row.name)}</strong>
          <span>{String(row.detail)}</span>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (v) => {
        const s = STATUS_BADGE[v as DemoInvoice['status']];
        return <Badge color={s.color} size="sm">{s.label}</Badge>;
      },
    },
    {
      key: 'amount',
      label: 'Amount',
      align: 'right',
      sortable: true,
      sortDirection: sortKey === 'amount' ? sortDir : 'selector',
      render: (_v, row) => (
        <Amount cents={Number(row.cents)} currency="EUR" locale="en-GB" onOpen={() => {}} label="Open amount" />
      ),
    },
  ];
  const rows = sortedInvoices.map((i) => ({ key: i.key, name: i.name, detail: i.detail, status: i.status, cents: i.cents, amount: i.cents }));

  return (
    <main className="ds-gallery">
      <h1 className="ds-gallery__title">Component gallery</h1>
      <p className="ds-gallery__intro">Every design-system component the product uses, in its main variants and states. Press Ctrl+K or Cmd+K to open the command palette.</p>
      <p className="ds-gallery__note">Left out because the product does not need them: FullCalendar, VerificationCodeField, payment inputs, RadarChart and ActivityGauge.</p>
      <nav className="ds-gallery__toc" aria-label="Categories">
        {CATEGORIES.map((c) => (
          <a key={c.id} className="ds-gallery__toc-link" href={`#${c.id}`}>{c.title}</a>
        ))}
      </nav>

      <Category id="foundations" title="Foundations">
        <Section title="Icons (24px set, sizes 16, 20, 24)">
          {ICON_SAMPLES.map((n) => (
            <div key={n} className="ds-gallery__icon">
              <Icon name={n} size={24} />
              <span className="ds-gallery__label">{n}</span>
            </div>
          ))}
          <Variant label="Sizes">
            <div className="ds-gallery__inline">
              <Icon name="home-01" size={16} />
              <Icon name="home-01" size={20} />
              <Icon name="home-01" size={24} />
            </div>
          </Variant>
        </Section>
        {COLOUR_GROUPS.map((g) => (
          <Section key={g.title} title={`Colours: ${g.title}`}>
            {g.roles.map((r) => (
              <div key={r} className="ds-gallery__swatch-item">
                <span className={`ds-gallery__swatch ds-gallery__swatch--${r}`} />
                <span className="ds-gallery__label">--ds-{r}</span>
              </div>
            ))}
          </Section>
        ))}
        <Section title="Type scale">
          <div className="ds-gallery__type-list">
            {TYPE_SCALE.map((s) => (
              <div key={s} className="ds-gallery__type-row">
                <span className="ds-gallery__label">{s}</span>
                <span className={`ds-gallery__type ds-gallery__type--${s}`}>Books arrived from four loads</span>
              </div>
            ))}
            <div className="ds-gallery__type-row">
              <span className="ds-gallery__label">weights</span>
              <span className="ds-gallery__type ds-gallery__type--base">
                <span className="ds-gallery__w400">Regular </span>
                <span className="ds-gallery__w500">Medium </span>
                <span className="ds-gallery__w600">Semibold</span>
              </span>
            </div>
          </div>
        </Section>
      </Category>

      <Category id="actions" title="Actions">
        <Section title="Call to action">
          <Variant label="cta, one per screen">
            <Button hierarchy="cta" size="lg" iconTrailing={<Icon name="arrow-right" size={20} />}>
              Start with VAT
            </Button>
          </Variant>
          <Variant label="cta, disabled">
            <Button hierarchy="cta" size="lg" disabled>
              Sign off
            </Button>
          </Variant>
          <p className="ds-gallery__note">
            Off-black text on coral: 7.77:1 (6.40:1 on hover), AAA. Agent F's site uses white on coral, which is 2.48:1 and fails WCAG AA. The focus ring is off-black, since coral against the off-white canvas is 2.35:1.
          </p>
        </Section>
        <Section title="Button hierarchies">
          {(['cta', 'primary', 'secondary', 'link-color', 'link-gray'] as const).map((h) => (
            <Variant key={h} label={h}>
              <Button hierarchy={h}>Confirm</Button>
            </Variant>
          ))}
        </Section>
        <Section title="Button sizes">
          {(['sm', 'md', 'lg', 'xl'] as const).map((s) => (
            <Variant key={s} label={s}>
              <Button size={s} hierarchy="primary">Confirm</Button>
            </Variant>
          ))}
        </Section>
        <Section title="Button states and icons">
          <Variant label="Loading">
            <Button hierarchy="primary" loading loadingText="Saving">Save</Button>
          </Variant>
          <Variant label="Disabled">
            <Button hierarchy="primary" disabled>Confirm</Button>
            <Button hierarchy="secondary" disabled>Confirm</Button>
          </Variant>
          <Variant label="Icon leading and trailing">
            <Button hierarchy="secondary" iconLeading={<Icon name="plus" size={20} />}>Add</Button>
            <Button hierarchy="secondary" iconTrailing={<Icon name="arrow-right" size={20} />}>Next</Button>
          </Variant>
          <Variant label="Icon only">
            <Button hierarchy="secondary" iconOnly aria-label="Search" iconLeading={<Icon name="search-lg" size={20} />} />
          </Variant>
        </Section>
        <Section title="ButtonGroup">
          <Variant label="Default">
            <ButtonGroup
              items={[{ key: 'all', label: 'All' }, { key: 'open', label: 'Open' }, { key: 'done', label: 'Done' }]}
              value={group}
              onChange={setGroup}
            />
          </Variant>
          <Variant label="With leading icon">
            <ButtonGroup
              icon="leading"
              items={[
                { key: 'all', label: 'All', icon: <Icon name="folder" size={20} /> },
                { key: 'open', label: 'Open', icon: <Icon name="clock" size={20} /> },
                { key: 'off', label: 'Disabled', icon: <Icon name="lock-01" size={20} />, disabled: true },
              ]}
              value={group}
              onChange={setGroup}
            />
          </Variant>
        </Section>
      </Category>

      <Category id="navigation" title="Navigation">
        <Section title="SidebarNavigation (grouped sections, counts, getting started, account)">
          <div className="ds-gallery__frame">
            <SidebarNavigation
              style="sections-subheadings"
              logo={<strong>Agent F</strong>}
              items={SIDEBAR_ITEMS}
              secondaryItems={[
                { key: 'settings', label: 'Settings', icon: <Icon name="settings-01" size={20} /> },
              ]}
              currentKey={navKey}
              onItemClick={setNavKey}
              searchPlaceholder="Search"
              searchShortcut="⌘K"
              featuredCard={{ title: 'Getting started', description: '3 of 5 done', progress: 60, showCloseButton: false }}
              accountCard={{ type: 'simple', name: 'Demo Person', email: 'demo@example.com', avatarInitials: 'DP' }}
            />
          </div>
        </Section>
        <Section title="NavItemBase">
          <Variant label="With count badge, current">
            <NavItemBase item={{ key: 'd', label: 'Decisions', icon: <Icon name="check-circle" size={20} />, badge: 11 }} current />
          </Variant>
          <Variant label="With count badge">
            <NavItemBase item={{ key: 'f', label: 'Found while checking', icon: <Icon name="search-lg" size={20} />, badge: 2 }} />
          </Variant>
          <Variant label="No badge">
            <NavItemBase item={{ key: 'b', label: 'Books', icon: <Icon name="folder" size={20} /> }} />
          </Variant>
        </Section>
        <Section title="NavAccountCard">
          <Variant label="Card">
            <NavAccountCard type="card" name="Demo Person" email="demo@example.com" avatarInitials="DP" />
          </Variant>
          <Variant label="Simple">
            <NavAccountCard type="simple" name="Demo Person" email="demo@example.com" avatarInitials="DP" />
          </Variant>
        </Section>
        <Section title="NavFeaturedCard (progress bar, Getting started 3 of 5)">
          <Variant label="Progress">
            <NavFeaturedCard title="Getting started" description="Step 3 of 5" progress={3} progressMax={5} progressLabel="3 of 5 done" showCloseButton={false} />
          </Variant>
        </Section>
        <Section title="HeaderNavigation">
          <div className="ds-gallery__frame">
            <HeaderNavigation
              logo={<strong>Agent F</strong>}
              items={SIDEBAR_ITEMS.slice(0, 4)}
              currentKey={navKey}
              onItemClick={setNavKey}
              actions={<Avatar size="sm" initials="DP" />}
            />
          </div>
        </Section>
      </Category>

      <Category id="data-display" title="Data display">
        <Section title="Table (sortable, two-line rows, amounts right-aligned) with Pagination">
          <div className="ds-gallery__wide">
            <Table
              columns={columns}
              rows={rows}
              onSort={(key, dir) => {
                setSortKey(key);
                setSortDir(dir === 'none' || dir === 'selector' ? 'asc' : dir);
              }}
            />
            <Pagination currentPage={page} totalPages={9} onPageChange={setPage} />
            <TableFooter total={214} page={page} pageSize={10} pageSizeOptions={[10, 25, 50]} onPageChange={setPage} onPageSizeChange={() => {}} pageSizeLabel={(n) => `${n} records`} pageSizeAriaLabel="Records per page" rangeLabel={`${(page - 1) * 10 + 1}\u2013${Math.min(page * 10, 214)} of 214`} ariaLabel="Pages" previousLabel="Previous page" nextLabel="Next page" pageLabel={(n) => `Page ${n}`} />
          </div>
        </Section>
        <Section title="Badge">
          <Variant label="Colours, pill">
            {(['gray', 'brand', 'success', 'warning', 'error', 'blue'] as const).map((c) => (
              <Badge key={c} color={c}>{c}</Badge>
            ))}
          </Variant>
          <Variant label="Sizes, with dot">
            <Badge size="sm" icon="dot" color="success">Done</Badge>
            <Badge size="md" icon="dot" color="warning">Waiting</Badge>
            <Badge size="lg" icon="dot" color="error">Failed</Badge>
          </Variant>
          <Variant label="Types">
            <Badge type="pill-color" color="brand">Pill</Badge>
            <Badge type="badge-color" color="brand">Badge</Badge>
            <Badge type="badge-modern" color="gray">Modern</Badge>
          </Variant>
        </Section>
        <Section title="Signal colours">
          <Variant label="Urgency and status, each with its word">
            <Badge color="error">Do now</Badge>
            <Badge color="warning">Next</Badge>
            <Badge color="gray">Can wait</Badge>
            <Badge color="success">Done</Badge>
            <Badge color="blue-light">Quick</Badge>
            <Badge color="warning" icon="only" iconElement={<Icon name="alert-triangle" size={12} />} />
            <Badge color="success" icon="icon-leading" iconElement={<Icon name="check" size={12} />}>Balanced</Badge>
          </Variant>
          <Variant label="Contrast (WCAG), at least 4.5:1">
            <table className="ds-gallery__contrast">
              <thead>
                <tr><th scope="col">Combination</th><th scope="col">Used for</th><th scope="col">Ratio</th></tr>
              </thead>
              <tbody>
                {SIGNAL_PAIRS.map((pair) => (
                  <tr key={pair.name}>
                    <th scope="row">{pair.name}</th>
                    <td>{pair.use}</td>
                    <td>{contrastOf(pair).toFixed(2)}:1</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Variant>
        </Section>
        <Section title="Tag">
          <Variant label="Text only, count, closable">
            <Tag>Tax</Tag>
            <Tag action="count" count={4}>Customers</Tag>
            {tags.map((t) => (
              <Tag key={t} action="x-close" onClose={() => setTags(tags.filter((x) => x !== t))}>{t}</Tag>
            ))}
          </Variant>
          <Variant label="Sizes, with dot, disabled">
            <Tag size="sm" icon="dot">Small</Tag>
            <Tag size="lg" icon="dot">Large</Tag>
            <Tag disabled>Disabled</Tag>
          </Variant>
        </Section>
        <Section title="MetricItem (figure cards)">
          <Variant label="Simple">
            <MetricItem type="simple" label="Open receivables" value="1,234" unit="invoices" />
          </Variant>
          <Variant label="Icon, with change">
            <MetricItem type="icon-01" label="Questions for you" value="11" icon={<Icon name="check-circle" size={20} />} change={{ value: '2', trend: 'positive' }} />
          </Variant>
          <Variant label="Chart">
            <MetricItem type="chart-01" label="Postings checked" value="4,200" chartData={[2, 4, 3, 6, 5, 8, 9]} />
          </Variant>
        </Section>
        <Section title="ChartMini and PieChart">
          <Variant label="ChartMini, positive">
            <ChartMini trend="positive" data={[2, 4, 3, 6, 5, 8, 9]} />
          </Variant>
          <Variant label="ChartMini, negative">
            <ChartMini trend="negative" data={[9, 7, 8, 5, 6, 3, 2]} />
          </Variant>
          <Variant label="PieChart with legend and hole">
            <PieChart
              size="sm"
              hole="50%"
              showLegend
              slices={[
                { label: 'Matched', color: 'var(--ds-success)', value: 70 },
                { label: 'To decide', color: 'var(--ds-warning)', value: 20 },
                { label: 'Unknown', color: 'var(--ds-neutral-300)', value: 10 },
              ]}
            />
          </Variant>
        </Section>
      </Category>

      <Category id="forms" title="Forms">
        <Section title="InputField">
          <Variant label="Default, hint">
            <InputField label="Company name" placeholder="Demo company" hintText="As on your invoices" />
          </Variant>
          <Variant label="Required, small">
            <InputField label="Reference" required size="sm" placeholder="REF-001" />
          </Variant>
          <Variant label="Error">
            <InputField label="E-mail" defaultValue="not-an-address" destructive errorMessage="This is not an e-mail address" />
          </Variant>
          <Variant label="Disabled">
            <InputField label="Locked" defaultValue="Cannot change" disabled />
          </Variant>
          <Variant label="Leading icon">
            <InputField label="Search" placeholder="Search" iconLeading={<Icon name="search-lg" size={20} />} />
          </Variant>
        </Section>
        <Section title="TextareaField">
          <Variant label="Default">
            <TextareaField label="Why this answer" placeholder="Optional note" hintText="Kept with the decision" />
          </Variant>
          <Variant label="Error">
            <TextareaField label="Note" destructive errorMessage="Add a note" />
          </Variant>
        </Section>
        <Section title="Select">
          <Variant label="Default, hint">
            <Select
              label="Language"
              placeholder="Choose"
              options={[{ key: 'en', label: 'English' }, { key: 'de', label: 'German' }, { key: 'nl', label: 'Dutch' }]}
              value={selectValue}
              onChange={setSelectValue}
            />
          </Variant>
          <Variant label="Disabled">
            <Select label="Role" placeholder="Locked" options={[{ key: 'a', label: 'A' }]} disabled />
          </Variant>
        </Section>
        <Section title="RadioGroup, icon-card (decision options)">
          <div className="ds-gallery__wide">
            <RadioGroup
              name="decision"
              type="icon-card"
              value={radio}
              onChange={setRadio}
              items={[
                { value: 'accept', label: 'Use the suggestion', description: 'Post these invoices to receivables.', icon: <Icon name="check-circle" size={20} /> },
                { value: 'change', label: 'Choose another account', description: 'Pick from your chart of accounts.', icon: <Icon name="folder" size={20} /> },
                { value: 'later', label: 'Leave for later', description: 'It stays on your list.', icon: <Icon name="clock" size={20} /> },
              ]}
            />
          </div>
        </Section>
        <Section title="Toggle">
          <Variant label="Interactive, with text">
            <Toggle pressed={toggleOn} onPressedChange={setToggleOn} label="Mask bank details" supportingText="Hidden for the tax advisor" />
          </Variant>
          <Variant label="Off, slim, disabled">
            <Toggle pressed={false} label="Off" />
            <Toggle type="slim" pressed label="Slim" />
            <Toggle disabled label="Disabled" />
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
        <Section title="DatePicker">
          <Variant label="Single date">
            <DatePicker placeholder="Pick a date" value={date} onChange={setDate} />
          </Variant>
          <Variant label="Calendar menu">
            <Calendar viewMonth={new Date(2026, 0, 1)} />
          </Variant>
        </Section>
      </Category>

      <Category id="people" title="People">
        <Section title="Avatar">
          <Variant label="Sizes">
            <div className="ds-gallery__inline">
              {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map((s) => (
                <Avatar key={s} size={s} initials="DP" />
              ))}
            </div>
          </Variant>
          <Variant label="Placeholder, online">
            <div className="ds-gallery__inline">
              <Avatar placeholder />
              <Avatar initials="AB" statusIcon="online" />
            </div>
          </Variant>
        </Section>
        <Section title="AvatarLabelGroup">
          <Variant label="Name and role">
            <AvatarLabelGroup initials="DP" name="Demo Person" secondaryText="Finance lead" />
          </Variant>
          <Variant label="Large, with status">
            <AvatarLabelGroup size="lg" initials="TA" name="Demo Advisor" secondaryText="Tax advisor" statusIcon="online" />
          </Variant>
        </Section>
      </Category>

      <Category id="feedback" title="Feedback">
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
      </Category>

      <Category id="overlays" title="Overlays">
        <Section title="Click to open">
          <Button hierarchy="secondary" onClick={() => setPanelOpen(true)}>SlideoutPanel</Button>
          <Button hierarchy="secondary" onClick={() => setPaletteOpen(true)}>CommandPalette</Button>
          <Button hierarchy="secondary" onClick={() => setModalOpen(true)}>Modal</Button>
        </Section>
      </Category>

      <Category id="structure" title="Structure">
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
      </Category>

      <Category id="product" title="Product patterns">
        <Section title="ProgressBar">
          <Variant label="Label beside">
            <ProgressBar value={4} max={5} label="4 of 5 done" ariaLabel="Loads" />
          </Variant>
          <Variant label="Label above, empty and full">
            <ProgressBar value={0} max={5} label="0 of 5 done" labelPosition="above" ariaLabel="Not started" />
            <ProgressBar value={5} max={5} label="5 of 5 done" labelPosition="above" ariaLabel="All done" />
          </Variant>
        </Section>
        <Section title="FigureCard">
          <Variant label="Money, opens lineage (a button)">
            <FigureCard label="Open receivables" icon={<Icon name="coins-01" size={20} />} change={{ label: "+47", tone: "positive" }} cents={123456789} currency="EUR" locale="en-GB" context="From 214 invoices" onOpen={() => {}} />
          </Variant>
          <Variant label="Provisional">
            <FigureCard label="Open payables" icon={<Icon name="bank" size={20} />} cents={987650} currency="EUR" locale="en-GB" state="provisional" stateLabel="Depends on an open question" context="From 96 invoices" onOpen={() => {}} />
          </Variant>
          <Variant label="Plain count, no lineage (not a button)">
            <FigureCard label="Questions for you" icon={<Icon name="help-circle" size={20} />} count={11} context="Two are quick" />
          </Variant>
          <Variant label="Unknown">
            <FigureCard label="Books balance" cents={null} currency="EUR" locale="en-GB" stateLabel="Unknown" context="Waiting for the last load" />
          </Variant>
        </Section>
        <Section title="StepList">
          <Variant label="Up next open; Done and Coming up closed">
            <StepList
              ariaLabel="Decisions"
              currentKey="b"
              onSelect={() => {}}
              groups={[
                { key: 'done', title: 'Done', items: [{ key: 'a', title: 'Bank accounts', description: 'Matched to the statements', urgencyLabel: 'Done', urgencyColor: 'success' }] },
                {
                  key: 'next',
                  title: 'Up next',
                  items: [
                    { key: 'b', title: 'VAT period', description: 'Needs your tax advisor', urgencyLabel: 'Do now', urgencyColor: 'brand', quickLabel: 'Quick' },
                    { key: 'c', title: 'Old invoices', description: 'Seven have no payment yet', urgencyLabel: 'Next' },
                  ],
                },
                { key: 'later', title: 'Coming up', items: [{ key: 'd', title: 'Year end', description: 'After the VAT answer', urgencyLabel: 'Can wait' }] },
              ]}
            />
          </Variant>
        </Section>
        <Section title="AskBox">
          <Variant label="Chips fill the field (Enter sends, Shift+Enter new line)">
            <AskBox label="Ask the guide" placeholder="Ask about your books" sendLabel="Send" onSend={() => {}} suggestionsLabel="Suggested questions" suggestions={[{ key: '1', label: 'Why is VAT first?' }, { key: '2', label: 'What changed after my last answer?' }]} />
          </Variant>
          <Variant label="Chips send straight away">
            <AskBox label="Ask for your own view" placeholder="Describe what you want to see" sendLabel="Show" suggestionMode="send" onSend={() => {}} suggestionsLabel="Examples" suggestions={[{ key: '1', label: 'Open invoices over €10,000' }, { key: '2', label: 'Payments without an invoice' }]} />
          </Variant>
        </Section>
        <Section title="AppShell: no panel (content only)">
          <div className="ds-gallery__shell">
            <AppShell
              sidebar={<div className="ds-gallery__shell-panel">{SIDEBAR_ITEMS.map((item) => <NavItemBase key={item.key} item={item} />)}</div>}
              sidebarLabel="Main"
              skipLabel="Skip to the content"
            >
              <PageHeader title="Decisions" subtitle="One muted line says what this page is for." back={{ label: 'All groups', onClick: () => {} }} search={{ label: 'Search', shortcut: '\u2318K', onOpen: () => {} }} guide={{ label: 'Ask your guide', pressed: false, onToggle: () => {} }} actions={<Button size="sm" hierarchy="cta">Hand over</Button>} />
              <p>Content area: the full width, for a decision, a table or the hand-over</p>
            </AppShell>
          </div>
        </Section>
        <Section title="AppShell: panel on the side (guide, lineage)">
          <div className="ds-gallery__shell">
            <AppShell
              panelPlacement="side"
              sidebar={<div className="ds-gallery__shell-panel">{SIDEBAR_ITEMS.map((item) => <NavItemBase key={item.key} item={item} />)}</div>}
              sidebarLabel="Main"
              skipLabel="Skip to the content"
              panelLabel="The guide"
              panel={<div className="ds-gallery__shell-panel"><AskBox label="Ask the guide" sendLabel="Send" onSend={() => {}} /></div>}
            >
              <PageHeader title="Decisions" subtitle="One muted line says what this page is for." search={{ label: 'Search', shortcut: '\u2318K', onOpen: () => {} }} guide={{ label: 'Ask your guide', pressed: false, onToggle: () => {} }} />
              <p>Content area</p>
            </AppShell>
          </div>
        </Section>
        <Section title="AppShell: ask box below the content">
          <div className="ds-gallery__shell">
            <AppShell
              panelPlacement="bottom"
              sidebar={<div className="ds-gallery__shell-panel">{SIDEBAR_ITEMS.map((item) => <NavItemBase key={item.key} item={item} />)}</div>}
              sidebarLabel="Main"
              skipLabel="Skip to the content"
              panelLabel="The guide"
              panel={<AskBox label="Ask for your own view" placeholder="Describe what you want to see" sendLabel="Show" onSend={() => {}} suggestionsLabel="Examples" suggestions={[{ key: '1', label: 'Open invoices over €10,000' }]} />}
            >
              <PageHeader title="Decisions" subtitle="One muted line says what this page is for." search={{ label: 'Search', shortcut: '\u2318K', onOpen: () => {} }} guide={{ label: 'Ask your guide', pressed: false, onToggle: () => {} }} />
              <p>Content area: books, a table or a view</p>
            </AppShell>
          </div>
        </Section>
        <Section title="AppShell: sidebar collapsed to an icon rail">
          <div className="ds-gallery__shell">
            <AppShell
              sidebarCollapsed
              sidebarLandmark={false}
              sidebar={<SidebarNavigation collapsed currentKey="decisions" items={SIDEBAR_ITEMS.map((item) => ({ ...item, compactBadge: item.badge }))} onCollapsedChange={() => {}} collapseLabel="Expand the menu" collapseShortcut={'\u2318\\'} footer={<Avatar size="sm" initials="DP" />} />}
              sidebarLabel="Main"
              skipLabel="Skip to the content"
            >
              <PageHeader title="Decisions" subtitle="One muted line says what this page is for." search={{ label: 'Search', shortcut: '\u2318K', onOpen: () => {} }} guide={{ label: 'Ask your guide', pressed: false, onToggle: () => {} }} />
              <p>Content area: the sidebar is 64px wide, each icon has a label on hover and focus</p>
            </AppShell>
          </div>
        </Section>
        <Section title="AppShell: ask box floating on the content">
          <div className="ds-gallery__shell">
            <AppShell
              panelPlacement="floating"
              sidebar={<div className="ds-gallery__shell-panel">{SIDEBAR_ITEMS.map((item) => <NavItemBase key={item.key} item={item} />)}</div>}
              sidebarLabel="Main"
              skipLabel="Skip to the content"
              panelLabel="The guide"
              panel={<AskBox label="Ask the guide" placeholder="Ask about your books" sendLabel="Send" onSend={() => {}} />}
            >
              <PageHeader title="Decisions" subtitle="One muted line says what this page is for." search={{ label: 'Search', shortcut: '\u2318K', onOpen: () => {} }} guide={{ label: 'Ask your guide', pressed: false, onToggle: () => {} }} />
              <p>Content area: the welcome or home screen</p>
            </AppShell>
          </div>
        </Section>
      </Category>

      <Category id="money" title="Amount">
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
      </Category>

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
