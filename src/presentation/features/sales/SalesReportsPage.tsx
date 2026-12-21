import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { CalendarClock, Printer } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { campaignFigures, lastSync, monthsOf, periodOf, productionLines, replyRate, SALES_PERIOD, scoreOf, sellers, targetOf } from '@/domain/sales/figures'
import { CAMPAIGN_STATUS, CHANNEL, METRIC, PLATFORM, PLATFORM_MAX, SEGMENT, type SalesSegment } from '@/domain/sales/model'
import { isNegative, lastProduction, productionOf, ratio } from '@/domain/sales/rules'
import { fullDay, longMonth } from '@/lib/dates'
import { count, money, moneyCompact, percent } from '@/lib/format'
import { GroupedColumns } from '../../charts/GroupedColumns'
import { seriesColor } from '../../charts/colors'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { Select } from '../../ui/Field'
import type { Column } from '../../ui/ListTable'
import { Tabs } from '../../ui/Tabs'
import { when } from '../relations/shared'
import { BarList, Meter, Panel, SalesPage, SalesTable } from './kit'
import { options, ownerOptions, roas, SALES_REPORT, useFilters, villaOptions, type Filters, type ReportSlug } from './useSales'

type Bars = Parameters<typeof BarList>[0]['rows']

const ABOUT: Record<ReportSlug, string> = { production: 'Nights, revenue, ADR and budget', targets: 'Each person against target', accounts: 'What each company brought', lost: 'Deals lost and why', activity: 'Calls, conversion, overdue', marketing: 'Spend, revenue and ROAS', reputation: 'Scores and reply rate' }
const SOURCE: Record<ReportSlug, string> = { production: 'account production and the budget in Targets', targets: 'production, activities and Targets', accounts: 'account production', lost: 'the pipeline', activity: 'activities and the pipeline', marketing: 'weekly campaign results', reputation: 'the reviews on file' }

/** S26: seven sales reports on the same records the pages show. */
export default function SalesReportsPage() {
  const f = useFilters()
  const slug = (Object.keys(SALES_REPORT) as ReportSlug[]).find((s) => s === f.get('report')) ?? 'production'
  return (
    <SalesPage>
      {(w) => {
        const period = periodOf(f.get('period'))
        const months = monthsOf(period, w.today)
        const sync = lastSync(w.runs, 'pms_read', w.today, f.get('villa'))
        return (
          <div className="space-y-4">
            <nav aria-label="Reports" className="grid grid-cols-2 gap-2 lg:grid-cols-4 print:hidden">
              {(Object.keys(SALES_REPORT) as ReportSlug[]).map((s) => (
                <Button key={s} variant={s === slug ? 'solid' : 'card'} aria-pressed={s === slug} className="h-auto min-h-16 flex-col items-start justify-center gap-0.5 px-4 text-left whitespace-normal" onClick={() => f.set({ report: s, sort: '', dir: '' })}>
                  {SALES_REPORT[s]}
                  <span className="text-xs font-normal opacity-75">{ABOUT[s]}</span>
                </Button>
              ))}
            </nav>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <div className="no-scrollbar max-w-full overflow-x-auto">
                <Tabs label="Period" value={period} onChange={(v) => f.set({ period: v === 'month' ? '' : v })} options={options(SALES_PERIOD)} />
              </div>
              <Select compact tone="card" aria-label="Property" value={f.get('villa')} options={villaOptions(w, 'All properties')} onChange={(e) => f.set({ villa: e.target.value })} />
              <Select compact tone="card" aria-label="Segment" value={f.get('segment')} options={options(SEGMENT.map, 'All segments')} onChange={(e) => f.set({ segment: e.target.value })} />
              {w.me.position !== 'sales_executive' && <Select compact tone="card" aria-label="Owner" value={f.get('owner')} options={ownerOptions(w, 'All owners')} onChange={(e) => f.set({ owner: e.target.value })} />}
              {w.may('saveSchedule') && <Link to={`/sales/schedules?new=1&report=${encodeURIComponent(SALES_REPORT[slug])}`} className={buttonStyles({ variant: 'card', className: 'ml-auto' })}><CalendarClock aria-hidden className="size-4" /> Schedule</Link>}
              <Button variant="card" onClick={() => window.print()}>
                <Printer aria-hidden className="size-4" /> Print or save as PDF
              </Button>
            </div>
            <Card className="py-4">
              <h2 className="text-lg font-semibold tracking-tight">{SALES_REPORT[slug]}</h2>
              <p className="text-sm text-muted">{longMonth(`${months.from}-01`)}{months.to !== months.from && ` to ${longMonth(`${months.to}-01`)}`}, as of {fullDay(w.today)}</p>
              <p className="mt-1 text-xs text-muted">Source: {SOURCE[slug]}. {sync.at ? `Property system read ${when(sync.at)}${sync.stale ? ', older than a day' : ''}.` : 'The property system was never read.'}</p>
            </Card>
            <Report w={w} f={f} slug={slug} months={months} />
          </div>
        )
      }}
    </SalesPage>
  )
}

function Report({ w, f, slug, months }: { w: SalesWorkspace; f: Filters; slug: ReportSlug; months: { from: string; to: string } }) {
  const [villa, segment, owner] = [f.get('villa'), f.get('segment'), f.get('owner')]
  const inside = (day: string | null) => day !== null && day.slice(0, 7) >= months.from && day.slice(0, 7) <= months.to
  const account = (id: string) => w.accounts.find((a) => a.id === id)
  const accounts = w.accounts.filter((a) => (!segment || a.segment === segment) && (!owner || a.ownerId === owner))
  const ids = new Set(accounts.map((a) => a.id))
  const production = w.production.filter((p) => ids.has(p.accountId) && (!villa || p.villaId === villa))
  const deals = w.opportunities.filter((o) => (!villa || o.villaId === villa) && (!owner || o.ownerId === owner) && (!segment || account(o.accountId)?.segment === segment))
  /** One table, its bars above, and no export for a sales executive. */
  function view<T>(rows: readonly T[], rowKey: (r: T) => string, href: (r: T) => string, columns: readonly Column<T>[], title: string, bars: Bars, format: (n: number) => string): ReactNode {
    return (
      <>
        <Panel title={title}>
          <BarList label={title} rows={[...bars].sort((a, b) => b.value - a.value).slice(0, 8)} format={format} />
        </Panel>
        <SalesTable key={slug} label={SALES_REPORT[slug]} f={f} today={w.today} rows={rows} total={rows.length} rowKey={rowKey} href={href} columns={columns} exportName={`sales-${slug}`} />
      </>
    )
  }

  if (slug === 'production') {
    const span = [...new Set(w.targets.map((x) => x.month))].filter((m) => m >= months.from && m <= months.to)
    const budget = (villaId: string, seg: SalesSegment | '') => span.reduce((n, m) => n + targetOf(w.targets, '', 'revenue', m, villaId, seg), 0)
    const rows = productionLines({ accounts, production }, months).map((r) => ({ ...r, budget: budget(r.villaId, r.segment) }))
    const villas = [...new Set(rows.map((r) => r.villaId))]
    return (
      <>
        <Panel title="Room revenue against budget">
          <GroupedColumns className="h-64" label="Room revenue against budget by property" labels={villas.map(w.villaName)} series={[{ id: 'actual', label: 'Actual', color: seriesColor(1) }, { id: 'budget', label: 'Budget', color: seriesColor(0) }]} values={[villas.map((v) => rows.filter((r) => r.villaId === v).reduce((n, r) => n + r.revenue, 0)), villas.map((v) => budget(v, segment as SalesSegment | ''))]} format={moneyCompact} />
        </Panel>
        {view(rows, (r) => r.villaId + r.segment, (r) => `/sales/accounts?villa=${r.villaId}&segment=${r.segment}`, [
          { key: 'villa', header: 'Property', value: (r) => w.villaName(r.villaId), cell: (r) => w.villaName(r.villaId) },
          { key: 'segment', header: 'Segment', value: (r) => SEGMENT.map[r.segment], cell: (r) => SEGMENT.map[r.segment] },
          { key: 'nights', header: 'Room nights', align: 'right', value: (r) => r.roomNights, cell: (r) => count(r.roomNights), total: count },
          { key: 'revenue', header: 'Room revenue', align: 'right', value: (r) => r.revenue, cell: (r) => money(r.revenue), total: money },
          { key: 'adr', header: 'ADR', align: 'right', value: (r) => ratio(r.revenue, r.roomNights), cell: (r) => (r.roomNights ? money(Math.round(r.revenue / r.roomNights)) : 'N/A') },
          { key: 'budget', header: 'Budget', align: 'right', value: (r) => r.budget, cell: (r) => (r.budget ? money(r.budget) : 'Not set'), total: money },
          { key: 'variance', header: 'Variance', align: 'right', value: (r) => (r.budget ? r.revenue - r.budget : null), cell: (r) => (r.budget ? `${money(r.revenue - r.budget)} (${percent(r.revenue / r.budget - 1, { signed: true, digits: 0 })})` : 'N/A') },
        ], 'Room revenue by property and segment', rows.map((r) => ({ id: r.villaId + r.segment, label: `${w.villaName(r.villaId)}, ${SEGMENT.map[r.segment]}`, value: r.revenue })), moneyCompact)}
      </>
    )
  }
  const people = sellers(w.seats).filter((x) => (w.me.position !== 'sales_executive' || x.id === w.me.id) && (!owner || x.id === owner))
  const scores = people.map((x) => scoreOf({ ...w, accounts, production, opportunities: deals }, x.id, months, w.today))
  if (slug === 'targets') {
    const rows = scores.flatMap((s) => METRIC.keys.map((m) => ({ id: s.seatId + m, seatId: s.seatId, m, ...s[m] })))
    return view(rows, (r) => r.id, (r) => `/sales/accounts?owner=${r.seatId}`, [
      { key: 'name', header: 'Salesperson', value: (r) => w.seatName(r.seatId), cell: (r) => w.seatName(r.seatId) },
      { key: 'metric', header: 'Metric', value: (r) => METRIC.map[r.m], cell: (r) => METRIC.map[r.m] },
      { key: 'target', header: 'Target', align: 'right', value: (r) => r.target, cell: (r) => (r.m === 'revenue' ? money(r.target) : count(r.target)) },
      { key: 'actual', header: 'Actual', align: 'right', value: (r) => r.actual, cell: (r) => (r.m === 'revenue' ? money(r.actual) : count(r.actual)) },
      { key: 'pct', header: 'Achieved', align: 'right', value: (r) => ratio(r.actual, r.target), cell: (r) => <Meter value={ratio(r.actual, r.target)} label="Target achieved" /> },
    ], 'Revenue against target', scores.map((s) => ({ id: s.seatId, label: w.seatName(s.seatId), value: s.revenue.actual, note: `of ${moneyCompact(s.revenue.target)}` })), moneyCompact)
  }
  if (slug === 'activity')
    return view(scores, (s) => s.seatId, (s) => `/sales/activities?owner=${s.seatId}`, [
      { key: 'name', header: 'Salesperson', value: (s) => w.seatName(s.seatId), cell: (s) => w.seatName(s.seatId) },
      { key: 'calls', header: 'Calls', align: 'right', value: (s) => s.calls.actual, cell: (s) => s.calls.actual, total: count },
      { key: 'done', header: 'All activities', align: 'right', value: (s) => s.done, cell: (s) => s.done, total: count },
      { key: 'deals', header: 'Became a deal', align: 'right', value: (s) => s.dealsOpened, cell: (s) => s.dealsOpened, total: count },
      { key: 'rate', header: 'Conversion', align: 'right', value: (s) => ratio(s.dealsOpened, s.done), cell: (s) => (s.done ? percent(s.dealsOpened / s.done, { digits: 0 }) : 'N/A') },
      { key: 'overdue', header: 'Overdue', align: 'right', value: (s) => s.overdue, cell: (s) => s.overdue, total: count },
    ], 'Activities by person', scores.map((s) => ({ id: s.seatId, label: w.seatName(s.seatId), value: s.done })), count)
  if (slug === 'accounts') {
    const rows = accounts.map((a) => ({ a, ...productionOf(a.id, production, months.from, months.to) })).filter((r) => r.roomNights > 0 || r.a.status !== 'closed')
    return view(rows, (r) => r.a.id, (r) => `/sales/accounts/${r.a.id}?tab=production`, [
      { key: 'name', header: 'Account', value: (r) => r.a.name, cell: (r) => r.a.name },
      { key: 'tier', header: 'Tier', value: (r) => r.a.tier, cell: (r) => r.a.tier ?? 'Not set' },
      { key: 'owner', header: 'Owner', value: (r) => w.seatName(r.a.ownerId), cell: (r) => w.seatName(r.a.ownerId) },
      { key: 'nights', header: 'Room nights', align: 'right', value: (r) => r.roomNights, cell: (r) => count(r.roomNights), total: count },
      { key: 'revenue', header: 'Revenue', align: 'right', value: (r) => r.revenue, cell: (r) => money(r.revenue), total: money },
      { key: 'last', header: 'Last month with nights', value: (r) => lastProduction(r.a, w.production).month, cell: (r) => { const m = lastProduction(r.a, w.production).month; return m ? longMonth(`${m}-01`) : 'None' } },
    ], 'Revenue by account', rows.filter((r) => r.revenue > 0).map((r) => ({ id: r.a.id, label: r.a.name, value: r.revenue })), moneyCompact)
  }
  if (slug === 'lost') {
    const rows = deals.filter((o) => o.stage === 'lost' && inside(o.closedOn))
    const reasons = [...new Set(rows.map((o) => o.lost?.reason ?? 'Not given'))]
    return view(rows, (o) => o.id, (o) => `/sales/pipeline/${o.id}`, [
      { key: 'name', header: 'Deal', value: (o) => o.name, cell: (o) => o.name },
      { key: 'account', header: 'Account', value: (o) => w.accountName(o.accountId), cell: (o) => w.accountName(o.accountId) },
      { key: 'value', header: 'Value', align: 'right', value: (o) => o.value, cell: (o) => money(o.value), total: money },
      { key: 'reason', header: 'Reason', value: (o) => o.lost?.reason, cell: (o) => o.lost?.reason ?? 'Not given' },
      { key: 'closed', header: 'Lost on', value: (o) => o.closedOn, cell: (o) => fullDay(o.closedOn!) },
    ], 'Value lost by reason', reasons.map((r) => ({ id: r, label: r, value: rows.filter((o) => (o.lost?.reason ?? 'Not given') === r).reduce((n, o) => n + o.value, 0) })), moneyCompact)
  }
  if (slug === 'marketing') {
    const rows = w.campaigns.filter((c) => (!villa || c.villaIds.includes(villa)) && (!segment || c.segment === segment) && c.from.slice(0, 7) <= months.to && c.to.slice(0, 7) >= months.from).map((c) => ({ c, ...campaignFigures({ ...c, results: c.results.filter((r) => inside(r.week)) }, w) }))
    return view(rows, (r) => r.c.id, (r) => `/sales/campaigns/${r.c.id}`, [
      { key: 'name', header: 'Campaign', value: (r) => r.c.name, cell: (r) => r.c.name },
      { key: 'channel', header: 'Channel', value: (r) => r.c.channels.join(), cell: (r) => r.c.channels.map((x) => CHANNEL.map[x]).join(', ') },
      { key: 'status', header: 'Status', value: (r) => r.c.status, cell: (r) => CAMPAIGN_STATUS.map[r.c.status] },
      { key: 'spend', header: 'Spend', align: 'right', value: (r) => r.spend, cell: (r) => money(r.spend), total: money },
      { key: 'revenue', header: 'Revenue', align: 'right', value: (r) => r.revenue, cell: (r) => money(r.revenue), total: money },
      { key: 'pipeline', header: 'Pipeline', align: 'right', value: (r) => r.pipeline, cell: (r) => money(r.pipeline), total: money },
      { key: 'roas', header: 'ROAS', align: 'right', value: (r) => r.roas, cell: (r) => roas(r.roas) },
    ], 'Spend by campaign', rows.map((r) => ({ id: r.c.id, label: r.c.name, value: r.spend })), moneyCompact)
  }
  const reviews = w.reviews.filter((r) => (!villa || r.villaId === villa) && inside(r.at))
  const rows = PLATFORM.keys.map((p) => ({ p, list: reviews.filter((r) => r.platform === p) })).filter((x) => x.list.length > 0).map(({ p, list }) => ({ p, count: list.length, score: list.reduce((n, r) => n + r.score, 0) / list.length, negative: list.filter(isNegative).length, rate: replyRate(list) }))
  return view(rows, (r) => r.p, (r) => `/sales/reviews?platform=${r.p}`, [
    { key: 'platform', header: 'Platform', value: (r) => PLATFORM.map[r.p], cell: (r) => PLATFORM.map[r.p] },
    { key: 'count', header: 'Reviews', align: 'right', value: (r) => r.count, cell: (r) => r.count, total: count },
    { key: 'score', header: 'Average score', align: 'right', value: (r) => r.score, cell: (r) => `${r.score.toFixed(1)} of ${PLATFORM_MAX[r.p]}` },
    { key: 'negative', header: 'Negative', align: 'right', value: (r) => r.negative, cell: (r) => r.negative, total: count },
    { key: 'rate', header: 'Answered in a day', align: 'right', value: (r) => r.rate, cell: (r) => (r.rate === null ? 'N/A' : percent(r.rate, { digits: 0 })) },
  ], 'Reviews by platform', rows.map((r) => ({ id: r.p, label: PLATFORM.map[r.p], value: r.count })), count)
}
