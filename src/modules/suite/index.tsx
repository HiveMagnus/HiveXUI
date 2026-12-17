import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Activity, CheckCircle2, Clock } from 'lucide-react';
import { Panel, Button, Badge, StatCard, StatusDot, PageHeader, type Tone } from '../../components/ui';
import { Gauge } from '../../components/gauge';
import { Radar, radarRandom, type RadarBlip } from '../../components/radar';
import { Sparkline, TileTrend } from '../../components/sparkline';
import { latencyTone } from '../../components/tones';
import { series, useSessionSamples } from '../../lib/session-samples';
import { refreshRegistry, registryWarning, useRegistry } from '../../lib/registry';
import { readSuiteHealth } from '../../lib/suite-health';
import { pollWhileShown } from '../../lib/visible-poll';
import { RegistryProducts } from '../../components/registry-products';
import { OVERVIEW } from '@edition/overview';
import { StartByIntent } from './start-by-intent';
import { Attention } from './attention';
import { ProserCard } from './proser-card';
import { isAdministrator } from '../../lib/permissions';
import { useInventoryAvailable } from '../software/availability';
import type { ScreenProps } from '../../lib/routes';

/** One product's answer to its readiness probe. */
export interface OverviewRow {
  key: string;
  name: string;
  state: 'ready' | 'degraded' | 'denied' | 'unavailable';
  message: string;
  latencyMs?: number | undefined;
  required?: boolean | undefined;
}
const POLL_MS = 30_000;
/** A readiness answer slower than this is worth a color. */
const SLOW_MS = 500;
const stateTone = (state: OverviewRow['state']): Tone => (state === 'ready' ? 'success' : state === 'denied' || state === 'degraded' ? 'warning' : 'danger');

/**
 * The installation overview: each product's readiness probe and the Registry. The shell that shows
 * it exists only after an Oathweave sign-in. A runtime without one shows how to configure it, and
 * local mode shows Cindertrace's pages; neither opens this page.
 */
export default function SuiteOverview({ currentUser, onNavigate }: Partial<Pick<ScreenProps, 'currentUser' | 'onNavigate'>>) {
  const software = useInventoryAvailable(!!onNavigate && isAdministrator(currentUser ?? null)) === true;
  return <SuiteReadiness subject={currentUser ? currentUser.id || 'operator' : undefined} admin={isAdministrator(currentUser ?? null)} onSoftware={software && onNavigate ? () => onNavigate('software') : undefined} />;
}

/** Where an administrator compares the signed pins with what the hosts run. */
function SoftwareLink({ onOpen }: { onOpen: () => void }) {
  return (
    <Panel title="Installed software" eyebrow="Pins and hosts">
      <p>Compare the signed release's versions and image digests with what each host reports, and see where Magnus's npm install resolved a dependency differently.</p>
      <div><Button onClick={onOpen}>Open installed software</Button></div>
    </Panel>
  );
}

function SuiteReadiness({ onSoftware, admin, subject }: { admin: boolean; subject: string | undefined; onSoftware?: (() => void) | undefined }) {
  const [rows, setRows] = useState<OverviewRow[]>([]),
    [busy, setBusy] = useState(false),
    [checked, setChecked] = useState(false),
    [approvals, setApprovals] = useState(0);
  const registry = useRegistry();
  const registryProblem = registryWarning(registry);
  const running = useRef(false);
  async function refresh() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const [health] = await Promise.all([readSuiteHealth(), refreshRegistry()]);
      setRows(health.map((row) => ({ key: row.product, name: row.name, state: row.state, message: row.message, latencyMs: row.latencyMs, required: row.required })));
      setChecked(true);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
    return pollWhileShown(() => void refresh(), POLL_MS);
  }, []);
  return (
    <Overview
      rows={rows}
      checked={checked}
      subject={subject}
      approvals={approvals}
      busy={busy}
      onRefresh={() => void refresh()}
      description={
        <>
          {OVERVIEW.description}
          {registry.status === 'ready' ? <> Installation <code className="font-mono text-text-strong">{registry.installationId}</code></> : null}
        </>
      }
      onboarding={<>{OVERVIEW.Lead ? <OVERVIEW.Lead onWaiting={setApprovals} /> : null}{OVERVIEW.intents ? <StartByIntent admin={admin} rows={rows} /> : null}</>}
      notice={registryProblem ? <p role="status" className="warning-banner">{registryProblem}</p> : null}
    >
      {onSoftware ? <SoftwareLink onOpen={onSoftware} /> : null}
      <ProserCard />
      <RegistryProducts title="Installed products" />
    </Overview>
  );
}

function Overview({ rows, checked, subject, approvals, busy, onRefresh, description, notice, onboarding, children }: {
  rows: readonly OverviewRow[];
  checked: boolean;
  subject: string | undefined;
  /** Agent servers waiting for approval, as the edition's lead panel read them. */
  approvals: number;
  busy: boolean;
  onRefresh: () => void;
  description: ReactNode;
  notice?: ReactNode;
  onboarding?: ReactNode;
  children?: ReactNode;
}) {
  const ready = rows.filter((row) => row.state === 'ready').length;
  const attention = rows.length - ready;
  const latencies = rows.flatMap((row) => (row.latencyMs !== undefined ? [row.latencyMs] : []));
  const average = latencies.length ? Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length) : null;
  const slowest = rows.reduce<OverviewRow | undefined>((worst, row) => ((row.latencyMs ?? -1) > (worst?.latencyMs ?? -1) ? row : worst), undefined);
  const slow = (slowest?.latencyMs ?? 0) >= SLOW_MS;
  const samples = useSessionSamples('hive:readiness', checked ? { ready, attention, average, slowest: slowest?.latencyMs ?? null } : null, rows);
  const blips: RadarBlip[] = rows.map((row, index) => ({
    key: row.key,
    tone: row.state === 'ready' ? 'success' : row.state === 'unavailable' ? 'danger' : 'warning',
    distance: row.state === 'ready' ? 0.5 + radarRandom(index + 1) * 0.42 : 0.2 + radarRandom(index + 1) * 0.3,
    angle: (index * 360) / Math.max(1, rows.length) + radarRandom(index + 40) * 25,
  }));
  const posture = !checked ? { label: 'Checking', tone: 'neutral' as const } : rows.length === 0 ? { label: 'No products reported', tone: 'neutral' as const } : attention === 0 ? { label: 'All products ready', tone: 'success' as const } : { label: `${attention} ${attention === 1 ? 'product' : 'products'} not ready`, tone: 'warning' as const };
  return (
    <>
      <PageHeader
        eyebrow="Hive · installation"
        title={OVERVIEW.title}
        status={<Badge tone={posture.tone} dot>{posture.label}</Badge>}
        description={description}
        actions={
          <Button loading={busy} onClick={onRefresh}>
            Check readiness
          </Button>
        }
      />
      {notice}
      {onboarding}
      {OVERVIEW.hero ? <Panel className="grid-bg" aria-label="Installation status">
        <div className="hero-row">
          <Radar blips={blips} value={rows.length} unit="products" label={`Product radar: ${ready} ready of ${rows.length}`} />
          <Gauge value={rows.length ? (ready / rows.length) * 100 : null} label="Products ready" display={rows.length ? `${ready}/${rows.length}` : undefined} tone={!rows.length ? 'neutral' : attention ? 'warning' : 'success'} size={150} />
          <Gauge value={average === null ? null : Math.min(100, average / 5)} label="Avg response" display={average === null ? undefined : `${average}ms`} tone={average === null ? 'neutral' : latencyTone(average)} size={150} />
          <div className="hero-trend">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="stat-label">Response time, this session</span>
              <span className="flex items-center gap-3 text-xs text-text-muted">
                <span className="flex items-center gap-1.5"><StatusDot status="ONLINE" pulse={false} />{ready} ready</span>
                <span className="flex items-center gap-1.5"><StatusDot status={attention ? 'DEGRADED' : 'UNKNOWN'} pulse={false} />{attention} attention</span>
              </span>
            </div>
            <Sparkline values={series(samples, 'average')} tone="accent" width={480} height={96} stretch label="Average product response time this session" emptyLabel="The trend appears after the next check." />
          </div>
        </div>
      </Panel> : null}
      <div className="stats-grid">
        <StatCard label="Products ready" tone={attention ? 'warning' : 'success'} icon={<CheckCircle2 />} value={`${ready}/${rows.length}`} sub="answering their readiness check" footer={<TileTrend values={series(samples, 'ready')} tone={attention ? 'warning' : 'success'} />} />
        <Attention subject={subject} products={attention} approvals={approvals} />
        <StatCard label="Avg response" tone="accent" icon={<Activity />} value={average === null ? '—' : `${average} ms`} sub="across product readiness checks" footer={<Sparkline values={series(samples, 'average')} tone="accent" width={240} height={30} stretch live={false} emptyLabel="" />} />
        <StatCard label="Slowest" tone={slow ? 'warning' : 'neutral'} icon={<Clock />} value={slowest?.latencyMs !== undefined ? `${slowest.latencyMs} ms` : '—'} sub={slowest?.name ?? 'No answers yet'} footer={<Sparkline values={series(samples, 'slowest')} tone={slow ? 'warning' : 'neutral'} width={240} height={30} stretch live={false} emptyLabel="" />} />
      </div>
      <Panel title="Products" eyebrow="Readiness">
        <div className="product-grid">
          {rows.map((row) => {
            const tone = stateTone(row.state);
            return (
              <div className={`product-tile product-tile--${tone}`} key={row.key}>
                <div className="product-tile__row">
                  <span className="product-tile__name">{row.name}</span>
                  <Badge tone={tone} dot>{row.state}</Badge>
                </div>
                <span className="text-sm text-text-muted">{row.message}</span>
                <div className="product-tile__row">
                  {row.latencyMs !== undefined ? <span className="num data-figure text-xs text-text-muted">{row.latencyMs} ms</span> : <span />}
                  {row.required ? <Badge>Required</Badge> : null}
                </div>
              </div>
            );
          })}
        </div>
        <p>
          Readiness checks verify service availability. Migration and workflow
          acceptance are recorded separately by the Hive controller.
        </p>
      </Panel>
      {children}
    </>
  );
}
