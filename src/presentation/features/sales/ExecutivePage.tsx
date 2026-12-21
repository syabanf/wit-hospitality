import { useState } from 'react'
import { Link } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { lastSync, marketIndices } from '@/domain/sales/figures'
import { periodLabel } from '@/domain/payroll'
import { SEGMENT } from '@/domain/sales/model'
import { alertsOf, groupTasks, isLiveGroup, isOpen, weighted } from '@/domain/sales/rules'
import { addDays, addMonths, fullDay, shortDay, shortMonth, startOfMonth } from '@/lib/dates'
import { count, moneyCompact, percent } from '@/lib/format'
import { GroupedColumns } from '../../charts/GroupedColumns'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Select } from '../../ui/Field'
import { Gate } from '../../ui/Gate'
import { StatTile } from '../../ui/StatTile'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { when } from '../relations/shared'
import { AlertList } from './AlertList'
import { ChartCard, Source } from './ChartCard'
import { BarList, Panel, SalesPage, SalesTable, StackedBars } from './kit'
import { DeadlineChart } from './salesCharts'
import { EXECUTIVE, monthsAhead, options, useFilters, villaOptions } from './useSales'

const PERIOD = { day: 'Today', month: 'Month to date', year: 'Year to date', next: 'Next 90 days' } as const
type Period = keyof typeof PERIOD
const VIEWS = { overview: 'Overview', revenue: 'Revenue', market: 'Market', pace: 'Pace' } as const
type View = keyof typeof VIEWS
type Row = Record<string, unknown>

const num = (v: unknown) => Number(v ?? 0) || 0
const sum = (rows: readonly Row[], key: string) => rows.reduce((n, x) => n + num(x[key]), 0)
const change = (now: number, before: number) => (before ? now / before - 1 : null)
/** Ratios come from summed nights and money, never from averaged ratios. */
function kpi(rows: readonly Row[], available: 'sellable' | 'available' = 'sellable') {
  const [sellable, sold, revenue] = [sum(rows, available), sum(rows, 'sold'), sum(rows, 'revenue')]
  return { sellable, sold, revenue, occupancy: sellable ? sold / sellable : 0, adr: sold ? revenue / sold : 0, revpar: sellable ? revenue / sellable : 0 }
}
const monthName = (m: string) => shortMonth(`${m}-01`)
const lastDay = (m: string) => addDays(addMonths(`${m}-01`, 1), -1)
const index = (v: number | undefined) => (v === undefined ? 'N/A' : v.toFixed(1))

/** The range of a period and the same stretch before it. */
function rangeOf(period: Period, today: string) {
  if (period === 'day') return { from: today, to: today, beforeFrom: addDays(today, -7), beforeTo: addDays(today, -7), against: 'the same day last week' }
  if (period === 'next') return { from: today, to: addDays(today, 89), beforeFrom: addDays(today, -90), beforeTo: addDays(today, -1), against: 'the last 90 days' }
  const back = period === 'month' ? -1 : -12
  const from = period === 'month' ? startOfMonth(today) : `${today.slice(0, 4)}-01-01`
  return { from, to: today, beforeFrom: addMonths(from, back), beforeTo: addMonths(today, back), against: period === 'month' ? 'last month to this day' : 'last year to this day' }
}

/** S02: the hotel's figures beside the sales pipeline, per property, with what is urgent. */
export default function ExecutivePage() {
  return <SalesPage>{(w) => (EXECUTIVE.includes(w.me.position) ? <Executive w={w} /> : <EmptyState title="For management">The General Manager, the Director of Sales & Marketing and the owner read this page.</EmptyState>)}</SalesPage>
}

type Ask = readonly [slug: string, from: string, to: string]
/** The console reports one tab reads, by name. Each tab asks for its own, so the others cost nothing. */
function useRows<K extends string>(villaId: string | undefined, asks: Record<K, Ask>) {
  const { reports } = useServices()
  return useResource(`sales.executive:${JSON.stringify([villaId, asks])}`, async () => {
    const lists = await Promise.all((Object.entries(asks) as [K, Ask][]).map(async ([name, [slug, from, to]]) => [name, (await reports.run(slug, { from, to, villaId })).rows as Row[]] as const))
    return Object.fromEntries(lists) as Record<K, Row[]>
  })
}
const ofMonth = (rows: readonly Row[], month: string) => rows.filter((x) => x.month === periodLabel(month))
const BACK = { to: '/sales', label: 'Back to sales' }

function Executive({ w }: { w: SalesWorkspace }) {
  const f = useFilters()
  const period = (Object.keys(PERIOD) as Period[]).find((p) => p === f.get('period')) ?? 'month'
  const view = (Object.keys(VIEWS) as View[]).find((v) => v === f.get('view')) ?? 'overview'
  const villaId = f.get('villa') || undefined
  const r = rangeOf(period, w.today)
  const pms = lastSync(w.runs, 'pms_read', w.today, villaId)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs label="View" value={view} onChange={(v) => f.set({ view: v === 'overview' ? '' : v })} options={options(VIEWS) as { value: View; label: string }[]} />
        <div className="no-scrollbar max-w-full overflow-x-auto">
          <Tabs label="Period" value={period} onChange={(v) => f.set({ period: v === 'month' ? '' : v })} options={options(PERIOD) as { value: Period; label: string }[]} />
        </div>
        <Select compact tone="card" aria-label="Property" value={f.get('villa')} options={villaOptions(w, 'All properties')} onChange={(e) => f.set({ villa: e.target.value })} />
      </div>
      <p className="text-sm text-muted">{fullDay(r.from)} to {fullDay(r.to)}, against {r.against}. <Source w={w} feed="pms_read" villaId={villaId} />.</p>
      {pms.stale && <p role="status" className="rounded-card bg-accent-soft p-4 text-sm">The property feed is stale{pms.at && `: the last good read was ${when(pms.at)}`}. Check it in the <Link to="/sales/integrations?connector=pms_read" className="font-medium text-accent-text underline">Integration center</Link>.</p>}
      {view === 'overview' && <Overview w={w} period={period} villaId={villaId} />}
      {view === 'revenue' && <Revenue w={w} period={period} villaId={villaId} />}
      {view === 'market' && <Market w={w} villaId={villaId} />}
      {view === 'pace' && <Pace w={w} villaId={villaId} />}
    </div>
  )
}

interface ViewProps {
  w: SalesWorkspace
  villaId: string | undefined
}
/** The last six months, the running one included. */
const recent = (today: string) => monthsAhead(addMonths(today, -5), 6)

/** One property's month against its comp set; without a report there is no index. */
function indicesOf(w: SalesWorkspace, rows: readonly Row[], villaId: string, month: string) {
  const own = kpi(rows.filter((x) => x.villa === w.villaName(villaId)), 'available')
  return own.sold > 0 ? marketIndices(own, w.market.find((m) => m.villaId === villaId && m.month === month)) : null
}

function Overview({ w, period, villaId }: ViewProps & { period: Period }) {
  const r = rangeOf(period, w.today)
  const month = w.today.slice(0, 7)
  // One day makes no trend, so Today shows the two weeks up to it.
  const trendFrom = period === 'day' ? addDays(w.today, -13) : period === 'year' ? addDays(w.today, -89) : r.from
  const resource = useRows(villaId, { now: ['occupancy', r.from, r.to], before: ['occupancy', r.beforeFrom, r.beforeTo], daily: ['rm-daily', trendFrom, r.to], budget: ['rm-budget', `${month}-01`, lastDay(month)], monthly: ['rm-monthly', `${month}-01`, lastDay(month)] })
  return <Gate resource={resource} what="figures" back={BACK}>{(d) => <OverviewFigures w={w} d={d} period={period} villaId={villaId} />}</Gate>
}

function OverviewFigures({ w, d, period, villaId }: ViewProps & { period: Period; d: Record<'now' | 'before' | 'daily' | 'budget' | 'monthly', Row[]> }) {
  const f = useFilters()
  const [a, b] = [kpi(d.now), kpi(d.before)]
  const open = w.opportunities.filter((o) => isOpen(o) && (!villaId || o.villaId === villaId))
  const alerts = alertsOf(w, w.today).filter((x) => !x.resolved && x.severity === 'high' && (!villaId || x.villaId === villaId))
  const groups = w.groups.filter((g) => isLiveGroup(g) && (!villaId || g.villaId === villaId))
  const month = w.today.slice(0, 7)
  // The budget is monthly, so a variance compares the month's revenue with the same share of its budget.
  const share = Number(w.today.slice(8)) / Number(lastDay(month).slice(8))
  const villas = [...new Set(d.now.map((x) => String(x.villa)))].map((name) => {
    const id = w.catalog.villas.find((v) => v.name === name)?.id ?? ''
    const budget = period === 'month' ? sum(d.budget.filter((x) => x.villa === name), 'budgetRevenue') * share : 0
    return { name, id, ...kpi(d.now.filter((x) => x.villa === name)), budget, index: indicesOf(w, d.monthly, id, month), sync: lastSync(w.runs, 'pms_read', w.today, id) }
  })
  const labels = d.daily.map((x) => shortDay(String(x.date)))
  const trend = (id: string, title: string, key: string, format: (v: number) => string) => (
    <ChartCard w={w} feed="pms_read" villaId={villaId} title={title} note={`By day, ${labels[0] ?? ''} to ${labels.at(-1) ?? ''}`} data={{ head: ['Day', title], rows: d.daily.map((x, i) => [labels[i]!, format(num(x[key]))]) }}>
      <LineChart label={title} height={180} labels={labels} format={format} tick={format} series={[{ id, label: title, values: d.daily.map((x) => num(x[key])), color: seriesColor(1), area: true }]} />
    </ChartCard>
  )
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile label="Occupancy" value={percent(a.occupancy)} change={change(a.occupancy, b.occupancy)} to="/reports/occupancy" />
        <StatTile label="ADR" value={moneyCompact(a.adr)} change={change(a.adr, b.adr)} to="/revenue" />
        <StatTile label="RevPAR" value={moneyCompact(a.revpar)} change={change(a.revpar, b.revpar)} to="/revenue" />
        <StatTile label="Room revenue" value={moneyCompact(a.revenue)} change={change(a.revenue, b.revenue)} to="/reports/rm-monthly" />
        <StatTile label="Sales forecast" value={moneyCompact(open.reduce((n, o) => n + weighted(o, w.settings), 0))} hint={`${open.length} open deals, weighted`} to="/sales/pipeline" />
        <StatTile label="High alerts" value={alerts.length} hint={`${alerts.filter((x) => x.escalated).length} with a manager`} to="/sales/alerts?severity=high" />
      </div>
      <SalesTable
        label="Properties"
        f={f}
        today={w.today}
        rows={villas}
        total={villas.length}
        rowKey={(v) => v.name}
        href={(v) => `/property/${v.id}`}
        exportName="executive"
        defaultSort={{ key: 'revenue', dir: 'desc' }}
        columns={[
          { key: 'name', header: 'Property', value: (v) => v.name, cell: (v) => v.name },
          { key: 'available', header: 'Available', align: 'right', value: (v) => v.sellable, cell: (v) => count(v.sellable), hide: 'xl' },
          { key: 'sold', header: 'Sold', align: 'right', value: (v) => v.sold, cell: (v) => count(v.sold), hide: 'xl' },
          { key: 'occupancy', header: 'Occupancy', align: 'right', value: (v) => v.occupancy, cell: (v) => percent(v.occupancy) },
          { key: 'adr', header: 'ADR', align: 'right', value: (v) => v.adr, cell: (v) => moneyCompact(v.adr) },
          { key: 'revpar', header: 'RevPAR', align: 'right', value: (v) => v.revpar, cell: (v) => moneyCompact(v.revpar) },
          { key: 'revenue', header: 'Revenue', align: 'right', value: (v) => v.revenue, cell: (v) => moneyCompact(v.revenue), total: moneyCompact },
          { key: 'budget', header: 'Budget', align: 'right', value: (v) => Math.round(v.budget), cell: (v) => (v.budget ? moneyCompact(v.budget) : 'N/A'), hide: 'lg' },
          { key: 'variance', header: 'Variance', align: 'right', value: (v) => change(v.revenue, v.budget), cell: (v) => (v.budget ? percent(v.revenue / v.budget - 1, { signed: true }) : 'N/A'), hide: 'lg' },
          { key: 'mpi', header: 'MPI', align: 'right', value: (v) => v.index?.mpi, cell: (v) => index(v.index?.mpi), hide: 'xl' },
          { key: 'ari', header: 'ARI', align: 'right', value: (v) => v.index?.ari, cell: (v) => index(v.index?.ari), hide: 'xl' },
          { key: 'rgi', header: 'RGI', align: 'right', value: (v) => v.index?.rgi, cell: (v) => index(v.index?.rgi), hide: 'xl' },
          { key: 'sync', header: 'Last sync', value: (v) => v.sync.at, cell: (v) => (!v.sync.at ? 'Never' : v.sync.at.startsWith(w.today) ? v.sync.at.slice(11, 16) : `${shortDay(v.sync.at.slice(0, 10))}${v.sync.stale ? ', stale' : ''}`), hide: 'xl' },
        ]}
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {trend('occ', 'Occupancy', 'occupancy', (v) => percent(v, { digits: 0 }))}
        {trend('adr', 'ADR', 'adr', moneyCompact)}
        {trend('revpar', 'RevPAR', 'revpar', moneyCompact)}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <DeadlineChart w={w} tasks={groups.flatMap((g) => groupTasks(g, w.settings).map((task) => ({ g, task })))} />
        <Panel title="Urgent" action={<Link to="/sales/alerts" className="text-sm font-medium text-accent-text hover:underline">All alerts</Link>}>
          <AlertList w={w} alerts={alerts.slice(0, 6)} />
        </Panel>
      </div>
    </div>
  )
}

function Revenue({ w, period, villaId }: ViewProps & { period: Period }) {
  const r = rangeOf(period, w.today)
  const months = recent(w.today)
  const span = [`${months[0]}-01`, lastDay(months.at(-1)!)] as const
  // This report has no month column, so each month is a run of its own.
  const byMonth = Object.fromEntries(months.map((m): [string, Ask] => [m, ['revenue-source', `${m}-01`, lastDay(m)]]))
  const resource = useRows(villaId, { ...byMonth, monthly: ['rm-monthly', ...span], budget: ['rm-budget', ...span], sources: ['revenue-source', r.from, r.to] } as Record<string, Ask>)
  return <Gate resource={resource} what="figures" back={BACK}>{(d) => <RevenueFigures w={w} villaId={villaId} months={months} monthly={d.monthly!} budgets={d.budget!} sources={d.sources!} monthSources={months.map((m) => d[m]!)} />}</Gate>
}

function RevenueFigures({ w, villaId: villa, months, monthly, budgets, sources, monthSources }: ViewProps & { months: readonly string[]; monthly: Row[]; budgets: Row[]; sources: Row[]; monthSources: Row[][] }) {
  const labels = months.map(monthName)
  const revenue = months.map((m) => sum(ofMonth(monthly, m), 'revenue'))
  const budget = months.map((m) => sum(ofMonth(budgets, m), 'budgetRevenue'))
  const direct = (rows: readonly Row[]) => rows.filter((x) => !num(x.fees) && !/airbnb/i.test(String(x.source)))
  const net = monthSources.map((rows) => (sum(rows, 'nights') ? (sum(rows, 'revenue') - sum(rows, 'fees')) / sum(rows, 'nights') : 0))
  const share = monthSources.map((rows) => (sum(rows, 'revenue') ? sum(direct(rows), 'revenue') / sum(rows, 'revenue') : 0))
  const month = w.today.slice(0, 7)
  const segments = SEGMENT.keys.filter((s) => w.accounts.some((a) => a.segment === s))
  const mix = w.catalog.villas.filter((v) => !villa || v.id === villa).map((v) => ({ id: v.id, label: v.name, values: segments.map((s) => w.production.filter((p) => p.villaId === v.id && p.month === month && w.accounts.find((a) => a.id === p.accountId)?.segment === s).reduce((n, p) => n + p.revenue, 0)) })).filter((x) => x.values.some(Boolean))
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <ChartCard w={w} feed="pms_read" villaId={villa} className="xl:col-span-2" title="Room revenue against budget" note="By month, IDR" data={{ head: ['Month', 'Revenue', 'Budget', 'Variance'], rows: labels.map((l, i) => [l, moneyCompact(revenue[i]!), budget[i] ? moneyCompact(budget[i]!) : 'Not set', budget[i] ? percent(revenue[i]! / budget[i]! - 1, { signed: true }) : 'N/A']) }}>
        <GroupedColumns className="h-64" label="Room revenue against budget" labels={labels} series={[{ id: 'actual', label: 'Room revenue', color: seriesColor(1) }, { id: 'budget', label: 'Budget', color: seriesColor(0) }]} values={[revenue, budget]} format={moneyCompact} />
      </ChartCard>
      <ChartCard w={w} feed="pms_read" villaId={villa} title="Revenue by channel" note="Room revenue in the chosen period" data={{ head: ['Channel', 'Nights', 'Revenue', 'Share'], rows: sources.map((x) => [String(x.source), count(num(x.nights)), moneyCompact(num(x.revenue)), percent(num(x.share))]) }}>
        <BarList label="Revenue by channel" format={moneyCompact} rows={sources.map((x) => ({ id: String(x.source), label: String(x.source), value: num(x.revenue), note: percent(num(x.share), { digits: 0 }) }))} />
      </ChartCard>
      <ChartCard w={w} feed="pms_read" villaId={villa} title="Account revenue by segment" note={`${monthName(month)}, accounts sales looks after`} data={{ head: ['Property', ...segments.map((s) => SEGMENT.map[s])], rows: mix.map((x) => [x.label, ...x.values.map(moneyCompact)]) }}>
        <StackedBars label="Account revenue by segment" format={moneyCompact} rows={mix} series={segments.map((s, i) => ({ label: SEGMENT.map[s], color: seriesColor((i % 5) + 1) }))} />
      </ChartCard>
      <ChartCard w={w} feed="pms_read" villaId={villa} title="Net ADR" note="Room revenue less channel fees, per night sold" data={{ head: ['Month', 'Net ADR', 'Fees'], rows: labels.map((l, i) => [l, net[i] ? moneyCompact(net[i]!) : 'N/A', moneyCompact(sum(monthSources[i]!, 'fees'))]) }}>
        <LineChart label="Net ADR" height={180} labels={labels} format={moneyCompact} tick={moneyCompact} series={[{ id: 'net', label: 'Net ADR', values: net, color: seriesColor(1), area: true }]} />
      </ChartCard>
      <ChartCard w={w} feed="booking_engine" villaId={villa} title="Direct share" note="Revenue booked without a channel, of all room revenue" data={{ head: ['Month', 'Direct share'], rows: labels.map((l, i) => [l, percent(share[i]!)]) }}>
        <LineChart label="Direct share" height={180} max={1} labels={labels} format={(v) => percent(v, { digits: 0 })} tick={(v) => percent(v, { digits: 0 })} series={[{ id: 'direct', label: 'Direct share', values: share, color: seriesColor(3), area: true }]} />
      </ChartCard>
    </div>
  )
}

function Market({ w, villaId }: ViewProps) {
  const months = recent(w.today)
  const resource = useRows(villaId, { monthly: ['rm-monthly', `${months[0]}-01`, lastDay(months.at(-1)!)] })
  return <Gate resource={resource} what="figures" back={BACK}>{(d) => <MarketFigures w={w} villaId={villaId} months={months} monthly={d.monthly} />}</Gate>
}

function MarketFigures({ w, villaId, months, monthly }: ViewProps & { months: readonly string[]; monthly: Row[] }) {
  // Indices of different comp sets do not average, so the chart shows one property at a time.
  const id = villaId ?? w.market[0]?.villaId ?? ''
  const points = months.map((m) => ({ m, label: monthName(m), comp: w.market.find((x) => x.villaId === id && x.month === m), index: indicesOf(w, ofMonth(monthly, m), id, m) })).filter((p) => p.index)
  const line = (key: 'mpi' | 'ari' | 'rgi') => points.map((p) => p.index![key])
  const compSet = w.master.filter((m) => m.kind === 'comp_set' && m.active)
  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <ChartCard w={w} feed="str" villaId={id} title={`Market indices, ${w.villaName(id)}`} note="100 means level with the comp set. Pick another property above" data={{ head: ['Month', 'MPI', 'ARI', 'RGI', 'Comp occupancy', 'Comp ADR'], rows: points.map((p) => [p.label, index(p.index!.mpi), index(p.index!.ari), index(p.index!.rgi), percent(p.comp!.occupancy, { digits: 0 }), moneyCompact(p.comp!.adr)]) }}>
        <LineChart label="Market indices" height={280} labels={points.map((p) => p.label)} format={(v) => v.toFixed(1)} tick={(v) => String(Math.round(v))} series={[{ id: 'mpi', label: 'MPI, occupancy', values: line('mpi'), color: seriesColor(1) }, { id: 'ari', label: 'ARI, rate', values: line('ari'), color: seriesColor(2) }, { id: 'rgi', label: 'RGI, revenue', values: line('rgi'), color: seriesColor(3) }, { id: 'fair', label: 'Level, 100', values: points.map(() => 100), color: seriesColor(0), muted: true }]} />
      </ChartCard>
      <Panel title="Comp set" action={<Link to="/sales/settings?tab=comp_set" className="text-sm font-medium text-accent-text hover:underline">Edit</Link>}>
        {compSet.length === 0 ? <p className="text-sm text-muted">No competitor listed.</p> : <ul className="space-y-2 text-sm">{compSet.map((c) => <li key={c.id}><span className="font-medium">{c.label}</span><span className="block text-xs text-muted">{c.value}</span></li>)}</ul>}
      </Panel>
    </div>
  )
}

function Pace({ w, villaId }: ViewProps) {
  const months = monthsAhead(w.today, 6)
  const resource = useRows(villaId, { pace: ['rm-pace', w.today, w.today], before: ['rm-monthly', addMonths(`${months[0]}-01`, -12), addMonths(lastDay(months.at(-1)!), -12)] })
  return <Gate resource={resource} what="figures" back={BACK}>{(d) => <PaceFigures w={w} villaId={villaId} rows={d.pace.map((p, i) => ({ month: months[i]!, now: p, before: ofMonth(d.before, addMonths(`${months[i]}-01`, -12).slice(0, 7)) })).slice(0, months.length)} />}</Gate>
}

function PaceFigures({ w, villaId, rows }: ViewProps & { rows: { month: string; now: Row; before: Row[] }[] }) {
  const [unit, setUnit] = useState<'nights' | 'revenue'>('nights')
  const books = rows.map((x) => num(x.now[unit]))
  const before = rows.map((x) => sum(x.before, unit === 'nights' ? 'sold' : 'revenue'))
  const labels = rows.map((x) => monthName(x.month))
  const compared = before.some(Boolean)
  const format = unit === 'nights' ? count : moneyCompact
  return (
    <ChartCard
      w={w}
      feed="pms_read"
      villaId={villaId}
      title="Booking pace"
      note="On the books today, by month of stay, beside what the same month sold last year in the end"
      action={<Button size="sm" variant="soft" onClick={() => setUnit(unit === 'nights' ? 'revenue' : 'nights')}>{unit === 'nights' ? 'Show revenue' : 'Show nights'}</Button>}
      data={{ head: ['Month', 'On the books', 'Last year', 'Difference'], rows: labels.map((l, i) => [l, format(books[i]!), before[i] ? format(before[i]!) : 'N/A', before[i] ? percent(books[i]! / before[i]! - 1, { signed: true }) : 'N/A']) }}
    >
      <LineChart label="Booking pace" height={260} labels={labels} format={format} tick={format} series={[{ id: 'books', label: 'On the books', values: books, color: seriesColor(1), area: true }, ...(compared ? [{ id: 'before', label: 'Same month last year', values: before, color: seriesColor(0), muted: true }] : [])]} />
      {!compared && <p className="mt-3 text-sm text-muted">The console holds no stays from these months last year, so there is nothing to compare yet.</p>}
    </ChartCard>
  )
}
