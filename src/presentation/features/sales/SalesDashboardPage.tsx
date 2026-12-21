import { Link } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { campaignFigures, monthsOf, periodOf, SALES_PERIOD, scoreOf, sellers, targetOf, totalOf, type Figure, type Score } from '@/domain/sales/figures'
import { METRIC, SEGMENT, type SalesContract, type TargetMetric } from '@/domain/sales/model'
import { achievement, alertsOf, isOpen, isOverdue, ratio, renewalAdvice } from '@/domain/sales/rules'
import { addMonths, shortMonth, startOfWeek } from '@/lib/dates'
import { count, moneyCompact, percent } from '@/lib/format'
import { ColumnChart } from '../../charts/ColumnChart'
import { buttonStyles } from '../../ui/buttonStyles'
import { DataTable } from '../../ui/DataTable'
import { Select } from '../../ui/Field'
import { StatTile } from '../../ui/StatTile'
import { Tabs } from '../../ui/Tabs'
import { AlertList } from './AlertList'
import { ChartCard } from './ChartCard'
import { Meter, Panel, SalesPage, SalesTable } from './kit'
import { AgingChart, CallsChart, CommitmentChart, ConversionChart, ForecastChart, LostChart, StageChart, WinRateChart } from './salesCharts'
import { followUpItems, monthsAhead, options, useFilters, villaOptions, type Filters } from './useSales'

const format = (metric: TargetMetric) => (metric === 'revenue' ? moneyCompact : count)
const TILE_LINK: Record<TargetMetric, string> = { room_nights: '/sales/reports?report=production', revenue: '/sales/reports?report=production', calls: '/sales/activities', new_accounts: '/sales/accounts?status=new' }

/** S03: targets, the leaderboard, the forecast, key accounts and what needs a hand today. */
export default function SalesDashboardPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(all) => {
        const w = cut(all, f)
        const period = periodOf(f.get('period'))
        const months = monthsOf(period, w.today)
        const executive = w.me.position === 'sales_executive'
        const owner = executive ? w.me.id : f.get('owner')
        const own = <T extends { ownerId: string | null }>(list: readonly T[]) => list.filter((r) => !owner || r.ownerId === owner)
        const scores = sellers(w.seats).filter((x) => !owner || x.id === owner).map((x) => scoreOf(w, x.id, months, w.today))
        const deals = own(w.opportunities)
        const contracts = own(w.contracts)
        const alerts = alertsOf(all, w.today).filter((a) => !a.resolved && (!owner || a.seatId === owner) && (!f.get('villa') || a.villaId === f.get('villa')))
        const late = own(w.activities).filter((a) => isOverdue(a, w.today))
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="no-scrollbar max-w-full overflow-x-auto">
                <Tabs label="Period" value={period} onChange={(v) => f.set({ period: v === 'month' ? '' : v })} options={options(SALES_PERIOD) as { value: keyof typeof SALES_PERIOD; label: string }[]} />
              </div>
              <Select compact tone="card" aria-label="Property" value={f.get('villa')} options={villaOptions(w, 'All properties')} onChange={(e) => f.set({ villa: e.target.value })} />
              <Select compact tone="card" aria-label="Segment" value={f.get('segment')} options={options(SEGMENT.map, 'All segments')} onChange={(e) => f.set({ segment: e.target.value })} />
              {!executive && <Select compact tone="card" aria-label="Salesperson" value={f.get('owner')} options={[{ value: '', label: 'Whole team' }, ...sellers(w.seats).map((x) => ({ value: x.id, label: x.name }))]} onChange={(e) => f.set({ owner: e.target.value })} />}
              <Link to="/sales/pipeline" className={buttonStyles({ variant: 'accent', className: 'ml-auto' })}>View pipeline</Link>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {METRIC.keys.map((m) => {
                const t = totalOf(scores, m)
                return <StatTile key={m} label={METRIC.map[m]} value={format(m)(t.actual)} hint={t.target ? `${percent(t.actual / t.target, { digits: 0 })} of ${format(m)(t.target)}` : 'No target set'} to={TILE_LINK[m]} />
              })}
            </div>
            <Leaderboard w={w} scores={scores} f={f} />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <CallsChart w={w} week={startOfWeek(w.today)} owner={owner} />
              <ConversionChart w={{ ...w, activities: own(w.activities) }} />
              <StageChart w={w} deals={deals.filter(isOpen)} />
              <ForecastChart w={w} deals={deals} />
              <WinRateChart w={w} deals={deals} />
              <LostChart w={w} deals={deals} />
              <Trend w={w} people={scores.map((s) => s.seatId)} nights={(m) => scores.reduce((n, s) => n + scoreOf(w, s.seatId, { from: m, to: m }, w.today).room_nights.actual, 0)} />
              <CommitmentChart w={w} contracts={contracts} />
            </div>
            <KeyAccounts w={w} contracts={contracts} />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <AgingChart w={w} title="Late follow-ups by person" items={followUpItems(late)} />
              <Panel title="Needs you today" action={<Link to="/sales/alerts" className="text-sm font-medium text-accent-text hover:underline">All {alerts.length} alerts</Link>}>
                <AlertList w={w} alerts={alerts.slice(0, 6)} />
              </Panel>
            </div>
            {w.me.position === 'marketing' && <MarketingLine w={w} />}
          </div>
        )
      }}
    </SalesPage>
  )
}

/** Keeps the records of one property and segment. */
function cut(w: SalesWorkspace, f: Filters): SalesWorkspace {
  const villa = f.get('villa')
  const segment = f.get('segment')
  if (!villa && !segment) return w
  const inSegment = (accountId: string) => !segment || w.accounts.find((a) => a.id === accountId)?.segment === segment
  const at = <T extends { villaId: string; accountId: string }>(list: readonly T[]) => list.filter((r) => (!villa || r.villaId === villa) && inSegment(r.accountId))
  return {
    ...w,
    production: at(w.production),
    opportunities: at(w.opportunities),
    groups: at(w.groups),
    contracts: at(w.contracts),
    activities: w.activities.filter((a) => inSegment(a.accountId) && (!villa || w.accounts.find((x) => x.id === a.accountId)?.villaId === villa)),
  }
}

const share = (x: Figure) => ratio(x.actual, x.target)
const Against = ({ figure, metric }: { figure: Figure; metric: TargetMetric }) => <>{format(metric)(figure.actual)}<span className="block text-xs text-muted">{figure.target ? `of ${format(metric)(figure.target)}` : 'No target'}</span></>

function Leaderboard({ w, scores, f }: { w: SalesWorkspace; scores: readonly Score[]; f: Filters }) {
  const homes = (id: string) => [...new Set(w.accounts.filter((a) => a.ownerId === id).map((a) => w.villaName(a.villaId)))].join(', ') || 'None'
  return (
    <section aria-label="Leaderboard">
      <h2 className="mb-3 text-lg font-semibold tracking-tight">Leaderboard</h2>
      <SalesTable
        label="Leaderboard"
        f={f}
        today={w.today}
        rows={scores}
        total={scores.length}
        rowKey={(s) => s.seatId}
        href={(s) => `/sales/accounts?owner=${s.seatId}`}
        exportName="sales-leaderboard"
        defaultSort={{ key: 'revenue', dir: 'desc' }}
        columns={[
          { key: 'name', header: 'Salesperson', value: (s) => w.seatName(s.seatId), cell: (s) => w.seatName(s.seatId) },
          { key: 'villas', header: 'Properties', value: (s) => homes(s.seatId), cell: (s) => homes(s.seatId), hide: 'xl' },
          { key: 'calls', header: 'Calls', align: 'right', value: (s) => s.calls.actual, cell: (s) => <Against figure={s.calls} metric="calls" /> },
          { key: 'accounts', header: 'New accounts', align: 'right', value: (s) => s.new_accounts.actual, cell: (s) => <Against figure={s.new_accounts} metric="new_accounts" />, hide: 'lg' },
          { key: 'nights', header: 'Room nights', align: 'right', value: (s) => s.room_nights.actual, cell: (s) => <Against figure={s.room_nights} metric="room_nights" /> },
          { key: 'revenue', header: 'Revenue', align: 'right', value: (s) => s.revenue.actual, cell: (s) => <Against figure={s.revenue} metric="revenue" /> },
          { key: 'achieved', header: 'Achieved', align: 'right', value: (s) => share(s.revenue), cell: (s) => <Meter value={share(s.revenue)} label="Revenue against target" />, hide: 'xl' },
          { key: 'forecast', header: 'Weighted forecast', align: 'right', value: (s) => s.forecast, cell: (s) => moneyCompact(s.forecast), hide: 'lg' },
          { key: 'win', header: 'Win rate', align: 'right', value: (s) => s.winRate, cell: (s) => (s.winRate === null ? 'N/A' : percent(s.winRate, { digits: 0 })), hide: 'lg' },
          { key: 'overdue', header: 'Overdue', align: 'right', value: (s) => s.overdue, cell: (s) => s.overdue || 'None' },
        ]}
      />
    </section>
  )
}

/** K13: room nights of the last six months against the targets of the people in view. */
function Trend({ w, people, nights }: { w: SalesWorkspace; people: readonly string[]; nights: (month: string) => number }) {
  const data = monthsAhead(addMonths(w.today, -5), 6).map((m) => ({ key: m, label: shortMonth(`${m}-01`), value: nights(m), target: people.reduce((n, id) => n + targetOf(w.targets, id, 'room_nights', m), 0) || undefined }))
  return (
    <ChartCard w={w} feed="pms_read" title="Room nights against target" note="Last six months, people in this view" data={{ head: ['Month', 'Room nights', 'Target'], rows: data.map((d) => [d.label, count(d.value), d.target ? count(d.target) : 'Not set']) }}>
      <ColumnChart className="h-60" label="Room nights by month" data={data} selected={data.at(-1)!.key} onSelect={() => undefined} format={count} showTargets showAxis />
    </ChartCard>
  )
}

function KeyAccounts({ w, contracts }: { w: SalesWorkspace; contracts: readonly SalesContract[] }) {
  const rows = contracts.filter((c) => c.status === 'active').map((c) => ({ c, ...achievement(c, w.production) })).sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))
  return (
    <Panel title="Key account productivity">
      {rows.length === 0 ? <p className="text-sm text-muted">No active contract in this view.</p> : (
        <DataTable
          label="Key account productivity"
          rows={rows}
          rowKey={(r) => r.c.id}
          columns={[
            { key: 'account', header: 'Account', cell: ({ c }) => <Link to={`/sales/contracts/${c.id}`} className="font-medium hover:underline">{w.accountName(c.accountId)}</Link> },
            { key: 'owner', header: 'Owner', cell: ({ c }) => w.seatName(c.ownerId) },
            { key: 'commitment', header: 'Commitment', align: 'right', cell: ({ c }) => count(c.commitment) },
            { key: 'actual', header: 'Actual', align: 'right', cell: ({ actual }) => count(actual) },
            { key: 'pct', header: 'Achieved', align: 'right', cell: ({ pct }) => <Meter value={pct} label="Commitment achieved" /> },
            { key: 'advice', header: 'Recommendation', cell: ({ pct }) => renewalAdvice(pct) },
          ]}
        />
      )}
    </Panel>
  )
}

function MarketingLine({ w }: { w: SalesWorkspace }) {
  const running = w.campaigns.filter((c) => c.status === 'running')
  return (
    <Panel title="Running campaigns">
      <ul className="space-y-2 text-sm">
        {running.map((c) => (
          <li key={c.id} className="flex justify-between gap-3">
            <Link to={`/sales/campaigns/${c.id}`} className="font-medium hover:underline">{c.name}</Link>
            <span className="tabular">{moneyCompact(campaignFigures(c, w).spend)} spent</span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
