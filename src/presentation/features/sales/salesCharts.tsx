import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { callConversion, replyRate, sellers, winRateTrend } from '@/domain/sales/figures'
import { CHANNEL, OPEN_STAGES, PLATFORM, PLATFORM_MAX, STAGE, type ActionPlan, type Campaign, type IntegrationRun, type Opportunity, type Review, type ReviewPlatform, type SalesContract, type SalesGroup, type Stage } from '@/domain/sales/model'
import { achievement, isOpen, weighted, type GroupTask } from '@/domain/sales/rules'
import { addMonths, daysBetween, fullDay, shortDay, shortMonth, startOfWeek } from '@/lib/dates'
import { count, moneyCompact, percent, plural } from '@/lib/format'
import { ColumnChart } from '../../charts/ColumnChart'
import { GroupedColumns } from '../../charts/GroupedColumns'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Select } from '../../ui/Field'
import { ChartCard } from './ChartCard'
import { BarList, StackedBars } from './kit'
import { monthsAhead, roas } from './useSales'

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const whole = (v: number) => percent(v, { digits: 0 })
interface Props {
  w: SalesWorkspace
}

/** K09: finished calls of one week per salesperson, against the weekly target. */
export function CallsChart({ w, week, owner = '' }: Props & { week: string; owner?: string }) {
  const people = sellers(w.seats).filter((s) => s.position === 'sales_executive' && (!owner || s.id === owner) && (w.me.position !== 'sales_executive' || s.id === w.me.id))
  const rows = people.map((s) => ({ id: s.id, label: s.name, value: w.activities.filter((a) => a.ownerId === s.id && a.type === 'call' && a.doneAt && startOfWeek(a.at.slice(0, 10)) === week).length }))
  return (
    <ChartCard w={w} title="Calls against target" note={`Finished calls, week of ${shortDay(week)}. Target ${w.settings.weeklyCalls} each`} data={{ head: ['Salesperson', 'Calls', 'Target'], rows: rows.map((r) => [r.label, r.value, w.settings.weeklyCalls]) }}>
      <BarList label="Calls per salesperson" top={w.settings.weeklyCalls} format={count} rows={rows.map((r) => ({ ...r, note: `of ${w.settings.weeklyCalls}` }))} />
    </ChartCard>
  )
}

/** K28: deals opened from calls, over the calls of the 30 days before each week's end. */
export function ConversionChart({ w }: Props) {
  const points = callConversion(w.activities, w.today)
  return (
    <ChartCard w={w} title="Calls that open a deal" note="Share of finished calls with the outcome Opportunity, rolling 30 days" data={{ head: ['Week ending', 'Calls', 'Deals', 'Share'], rows: points.map((p) => [shortDay(p.day), p.calls, p.deals, p.rate === null ? 'N/A' : whole(p.rate)]) }}>
      <LineChart label="Calls that open a deal" labels={points.map((p) => shortDay(p.day))} series={[{ id: 'rate', label: 'Calls that open a deal', values: points.map((p) => p.rate ?? 0), color: seriesColor(1), area: true }]} max={1} format={whole} tick={whole} />
    </ChartCard>
  )
}

const AGES = [
  { label: 'Due today', test: (d: number) => d === 0 },
  { label: '1 to 3 days late', test: (d: number) => d >= 1 && d <= 3 },
  { label: '4 to 7 days late', test: (d: number) => d >= 4 && d <= 7 },
  { label: 'Over 7 days late', test: (d: number) => d > 7 },
]
/** K19: open follow-ups or alerts per person, by how late they are. */
export function AgingChart({ w, title, items }: Props & { title: string; items: ReadonlyArray<{ ownerId: string | null; due: string }> }) {
  const owners = [...new Set(items.map((x) => x.ownerId))]
  const rows = owners.map((id) => ({ id: id ?? 'none', label: w.seatName(id), values: AGES.map((g) => items.filter((x) => x.ownerId === id && g.test(daysBetween(x.due, w.today))).length) })).filter((r) => sum(r.values) > 0)
  return (
    <ChartCard w={w} title={title} note="Open items per person, by days late" data={{ head: ['Person', ...AGES.map((g) => g.label)], rows: rows.map((r) => [r.label, ...r.values]) }}>
      <StackedBars label={title} series={AGES.map((g, i) => ({ label: g.label, color: seriesColor(i + 1) }))} rows={rows} format={count} />
    </ChartCard>
  )
}


/** K10: open deals by stage; the toggle counts deals instead of rupiah. */
export function StageChart({ w, deals }: Props & { deals: readonly Opportunity[] }) {
  const [byCount, setByCount] = useState(false)
  const navigate = useNavigate()
  const rows = OPEN_STAGES.map((s) => {
    const list = deals.filter((o) => o.stage === s)
    return { id: s, label: STAGE.map[s], deals: list.length, amount: sum(list.map((o) => o.value)) }
  })
  return (
    <ChartCard
      w={w}
      title="Pipeline by stage"
      note={byCount ? 'Number of open deals' : 'Full value of open deals, IDR'}
      action={<Button size="sm" variant="soft" aria-pressed={byCount} onClick={() => setByCount(!byCount)}>{byCount ? 'Show value' : 'Count deals'}</Button>}
      data={{ head: ['Stage', 'Deals', 'Value'], rows: rows.map((r) => [r.label, r.deals, moneyCompact(r.amount)]) }}
    >
      <BarList label="Pipeline by stage" format={byCount ? count : moneyCompact} onPick={(id) => navigate(`/sales/pipeline?view=list&status=${id}`)} rows={rows.map((r) => ({ id: r.id, label: r.label, value: byCount ? r.deals : r.amount, note: byCount ? moneyCompact(r.amount) : plural(r.deals, 'deal') }))} />
    </ChartCard>
  )
}

/** K11: open deals times their stage's chance, by the month they should close. */
export function ForecastChart({ w, deals }: Props & { deals: readonly Opportunity[] }) {
  const open = deals.filter(isOpen)
  const months = [...new Set(open.map((o) => o.expectedClose.slice(0, 7)))].sort().slice(0, 8)
  const cell = (m: string, s: Stage) => sum(open.filter((o) => o.stage === s && o.expectedClose.startsWith(m)).map((o) => weighted(o, w.settings)))
  const rows = months.map((m) => ({ id: m, label: `${shortMonth(`${m}-01`)} ${m.slice(0, 4)}`, values: OPEN_STAGES.map((s) => cell(m, s)) }))
  return (
    <ChartCard w={w} title="Weighted forecast" note="Value times the chance of its stage, by expected close, IDR. Won deals stay out" data={{ head: ['Month', ...OPEN_STAGES.map((s) => STAGE.map[s]), 'Total'], rows: rows.map((r) => [r.label, ...r.values.map(moneyCompact), moneyCompact(sum(r.values))]) }}>
      <StackedBars label="Weighted forecast" series={OPEN_STAGES.map((s, i) => ({ label: STAGE.map[s], color: seriesColor(i + 1) }))} rows={rows} format={moneyCompact} />
    </ChartCard>
  )
}

/** K12: the win rate over the 90 days before each month's end. */
export function WinRateChart({ w, deals }: Props & { deals: readonly Opportunity[] }) {
  const points = winRateTrend(deals, w.today)
  return (
    <ChartCard w={w} title="Win rate" note="Won over won and lost, rolling 90 days" data={{ head: ['Until', 'Won', 'Lost', 'Win rate'], rows: points.map((p) => [shortDay(p.day), p.won, p.lost, p.rate === null ? 'N/A' : whole(p.rate)]) }}>
      <LineChart label="Win rate" labels={points.map((p) => shortDay(p.day))} max={1} series={[{ id: 'rate', label: 'Win rate', values: points.map((p) => p.rate ?? 0), color: seriesColor(1), area: true }]} format={whole} tick={whole} />
    </ChartCard>
  )
}

/** K12: what the lost deals were worth, by reason. */
export function LostChart({ w, deals }: Props & { deals: readonly Opportunity[] }) {
  const lost = deals.filter((o) => o.stage === 'lost')
  const rows = [...new Set(lost.map((o) => o.lost?.reason ?? 'Not given'))]
    .map((r) => {
      const list = lost.filter((o) => (o.lost?.reason ?? 'Not given') === r)
      return { id: r, label: r, value: sum(list.map((o) => o.value)), note: plural(list.length, 'deal') }
    })
    .sort((a, b) => b.value - a.value)
  return (
    <ChartCard w={w} title="Value lost by reason" note="Lost deals in this view, IDR" data={{ head: ['Reason', 'Deals', 'Value'], rows: rows.map((r) => [r.label, r.note, moneyCompact(r.value)]) }}>
      <BarList label="Value lost by reason" rows={rows} format={moneyCompact} />
    </ChartCard>
  )
}

/** K18: open deadlines by kind, with the tasks behind the one picked. */
export function DeadlineChart({ w, tasks }: Props & { tasks: ReadonlyArray<{ g: SalesGroup; task: GroupTask }> }) {
  const [kind, setKind] = useState('')
  const kinds = [...new Set(tasks.map((t) => t.task.label))]
  const rows = kinds.map((k) => ({ id: k, label: k, value: tasks.filter((t) => t.task.label === k).length })).sort((a, b) => b.value - a.value)
  return (
    <ChartCard w={w} title="Deadlines by type" note="Open group tasks late or due within 14 days" data={{ head: ['Task', 'Open'], rows: rows.map((r) => [r.label, r.value]) }}>
      <BarList label="Deadlines by type" rows={rows} format={count} onPick={(id) => setKind(kind === id ? '' : id)} />
      <ul className="mt-5 divide-y divide-line border-t border-line text-sm">
        {tasks.filter((t) => !kind || t.task.label === kind).slice(0, 6).map(({ g, task }) => (
          <li key={g.id + task.id} className="flex items-center justify-between gap-3 py-2">
            <Link to={`/sales/groups/${g.id}${task.page && `/${task.page}`}`} className="min-w-0 truncate hover:underline">
              <span className="font-medium">{task.label}</span>, {g.name}
            </Link>
            <Tag tone={task.due < w.today ? 'accent' : 'neutral'}>{task.due < w.today ? 'Late, ' : ''}{shortDay(task.due)}</Tag>
          </li>
        ))}
      </ul>
    </ChartCard>
  )
}

/** K22: contracts by the month they end; the toggle shows the nights they promised. */
export function ExpiryChart({ w, contracts }: Props & { contracts: readonly SalesContract[] }) {
  const [nights, setNights] = useState(false)
  const [month, setMonth] = useState('')
  const live = contracts.filter((c) => c.status === 'active')
  const inMonth = (m: string) => live.filter((c) => c.to.startsWith(m))
  const data = monthsAhead(w.today).map((m) => ({ key: m, label: shortMonth(`${m}-01`), value: nights ? sum(inMonth(m).map((c) => c.commitment)) : inMonth(m).length }))
  return (
    <ChartCard
      w={w}
      title="Contracts by expiry month"
      note={nights ? 'Room nights committed in active contracts' : 'Active contracts, next twelve months'}
      action={<Button size="sm" variant="soft" aria-pressed={nights} onClick={() => setNights(!nights)}>{nights ? 'Count contracts' : 'Show nights'}</Button>}
      data={{ head: ['Month', 'Contracts', 'Nights committed'], rows: data.map((d) => [d.label, inMonth(d.key).length, count(sum(inMonth(d.key).map((c) => c.commitment)))]) }}
    >
      <ColumnChart className="h-56" label="Contracts by expiry month" data={data} showAxis selected={month} onSelect={setMonth} format={count} />
      {month && (
        <ul className="mt-3 space-y-1 text-sm">
          {inMonth(month).map((c) => <li key={c.id}><Link className="text-accent-text hover:underline" to={`/sales/contracts/${c.id}`}>{w.accountName(c.accountId)}</Link>, {fullDay(c.to)}</li>)}
          {inMonth(month).length === 0 && <li className="text-muted">No contract ends in that month.</li>}
        </ul>
      )}
    </ChartCard>
  )
}

/** K14: nights that came in against the nights a contract promised. */
export function CommitmentChart({ w, contracts }: Props & { contracts: readonly SalesContract[] }) {
  const navigate = useNavigate()
  const rows = contracts
    .filter((c) => c.status === 'active' && c.commitment > 0)
    .map((c) => ({ c, ...achievement(c, w.production) }))
    .sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))
    .slice(0, 8)
  return (
    <ChartCard w={w} feed="pms_read" title="Commitment achieved" note="Actual nights over committed nights in the contract dates; a full bar is 100%" data={{ head: ['Account', 'Committed', 'Came in', 'Achieved'], rows: rows.map((r) => [w.accountName(r.c.accountId), count(r.c.commitment), count(r.actual), r.pct === null ? 'N/A' : whole(r.pct)]) }}>
      <BarList label="Commitment achieved" format={whole} onPick={(id) => navigate(`/sales/contracts/${id}`)} rows={rows.map((r) => ({ id: r.c.id, label: w.accountName(r.c.accountId), value: r.pct ?? 0, note: `${count(r.actual)} of ${count(r.c.commitment)}` }))} />
    </ChartCard>
  )
}

/** K23: ad spend beside the revenue it brought, week by week. Lead campaigns earn pipeline, so they add spend only. */
export function SpendChart({ w, campaigns }: Props & { campaigns: readonly Campaign[] }) {
  const results = campaigns.flatMap((c) => c.results)
  const weeks = [...new Set(results.map((r) => r.week))].sort().slice(-12)
  const of = (key: 'spend' | 'revenue') => weeks.map((week) => sum(results.filter((r) => r.week === week).map((r) => r[key])))
  const spend = of('spend')
  const revenue = of('revenue')
  return (
    <ChartCard w={w} feed="ads" title="Spend and attributed revenue" note="By week, IDR" data={{ head: ['Week', 'Spend', 'Revenue', 'ROAS'], rows: weeks.map((x, i) => [shortDay(x), moneyCompact(spend[i]!), moneyCompact(revenue[i]!), roas(spend[i] ? revenue[i]! / spend[i]! : null)]) }}>
      <GroupedColumns className="h-56" label="Spend and attributed revenue" labels={weeks.map(shortDay)} series={[{ id: 'spend', label: 'Spend', color: seriesColor(2) }, { id: 'revenue', label: 'Revenue', color: seriesColor(1) }]} values={[spend, revenue]} format={moneyCompact} />
    </ChartCard>
  )
}

/** K24: website visits to started bookings to finished bookings. */
export function FunnelChart({ w, campaigns }: Props & { campaigns: readonly Campaign[] }) {
  const results = campaigns.flatMap((c) => c.results)
  const steps = [
    { id: 'sessions', label: 'Website visits', value: sum(results.map((r) => r.sessions)) },
    { id: 'starts', label: 'Bookings started', value: sum(results.map((r) => r.starts)) },
    { id: 'bookings', label: 'Bookings made', value: sum(results.map((r) => r.bookings)) },
  ]
  const share = (i: number) => (i > 0 && steps[i - 1]!.value > 0 ? percent(steps[i]!.value / steps[i - 1]!.value) : null)
  return (
    <ChartCard w={w} feed="booking_engine" title="Booking funnel" note="Visits from the campaigns, all weeks recorded" data={{ head: ['Step', 'Count', 'Of the step before'], rows: results.length ? steps.map((s, i) => [s.label, count(s.value), share(i) ?? 'N/A']) : [] }}>
      <BarList label="Booking funnel" format={count} rows={steps.map((s, i) => ({ ...s, note: share(i) ?? undefined }))} />
    </ChartCard>
  )
}

/** K25: revenue for each rupiah of ad spend, by channel; a channel without spend has none. */
export function RoasChart({ w, campaigns }: Props & { campaigns: readonly Campaign[] }) {
  const results = campaigns.filter((c) => c.objective === 'booking').flatMap((c) => c.results)
  const rows = CHANNEL.keys.flatMap((ch) => {
    const list = results.filter((r) => r.channel === ch)
    const spend = sum(list.map((r) => r.spend))
    const revenue = sum(list.map((r) => r.revenue))
    return list.length ? [{ id: ch, label: CHANNEL.map[ch], spend, revenue, value: spend ? revenue / spend : 0 }] : []
  })
  return (
    <ChartCard w={w} feed="ads" title="ROAS by channel" note="Attributed revenue over ad spend, booking campaigns" data={{ head: ['Channel', 'Spend', 'Revenue', 'ROAS'], rows: rows.map((r) => [r.label, moneyCompact(r.spend), moneyCompact(r.revenue), roas(r.spend ? r.value : null)]) }}>
      <BarList label="ROAS by channel" format={(v) => roas(v || null)} rows={rows.map((r) => ({ ...r, note: `on ${moneyCompact(r.spend)}` }))} />
    </ChartCard>
  )
}

/** K26: the average score a month, each platform on its own scale; the toggle puts them all on 100. */
export function RatingChart({ w, reviews }: Props & { reviews: readonly Review[] }) {
  const [platform, setPlatform] = useState<ReviewPlatform | ''>('google')
  const months = monthsAhead(addMonths(w.today, -5), 6)
  const shown = platform ? [platform] : PLATFORM.keys.filter((p) => reviews.some((r) => r.platform === p))
  const avg = (p: ReviewPlatform, m: string) => {
    const list = reviews.filter((r) => r.platform === p && r.at.startsWith(m))
    const mean = list.length ? sum(list.map((r) => r.score)) / list.length : null
    return { n: list.length, value: mean === null ? null : platform ? mean : (mean / PLATFORM_MAX[p]) * 100 }
  }
  const max = platform ? PLATFORM_MAX[platform] : 100
  const text = (v: number) => (platform ? v.toFixed(1) : String(Math.round(v)))
  const seen = months.filter((m) => shown.some((p) => avg(p, m).n > 0))
  return (
    <ChartCard
      w={w}
      feed="reviews"
      title="Review score by month"
      note={platform ? `Average on ${PLATFORM.map[platform]}, out of ${max}` : 'Average as a share of each platform’s scale, out of 100'}
      action={<Select compact aria-label="Platform of the chart" value={platform} options={[...PLATFORM.keys.map((p) => ({ value: p as string, label: PLATFORM.map[p] })), { value: '', label: 'All, out of 100' }]} onChange={(e) => setPlatform(e.target.value as ReviewPlatform | '')} />}
      data={{ head: ['Month', ...shown.map((p) => PLATFORM.map[p])], rows: seen.map((m) => [shortMonth(`${m}-01`), ...shown.map((p) => { const a = avg(p, m); return a.value === null ? 'N/A' : `${text(a.value)} (${a.n})` })]) }}
    >
      <LineChart label="Review score by month" labels={seen.map((m) => shortMonth(`${m}-01`))} max={max} format={text} tick={text} series={shown.map((p, i) => ({ id: p, label: PLATFORM.map[p], values: seen.map((m) => avg(p, m).value ?? 0), color: seriesColor(i + 1) }))} />
    </ChartCard>
  )
}

/** K27: what guests write about, and how many got an answer within a day. */
export function TopicChart({ w, reviews, onPick }: Props & { reviews: readonly Review[]; onPick: (topic: string) => void }) {
  const topics = [...new Set(reviews.flatMap((r) => r.topics))].map((t) => ({ id: t, label: t, value: reviews.filter((r) => r.topics.includes(t)).length })).sort((a, b) => b.value - a.value)
  const months = monthsAhead(addMonths(w.today, -5), 6).map((m) => ({ m, list: reviews.filter((r) => r.at.startsWith(m)) })).filter((x) => x.list.length > 0)
  return (
    <ChartCard w={w} feed="reviews" title="Topics and replies in time" note="One review can name several topics. Replies count within 24 hours" data={{ head: ['Topic', 'Reviews'], rows: topics.map((t) => [t.label, t.value]) }}>
      <BarList label="Reviews by topic" format={count} rows={topics.slice(0, 6)} onPick={onPick} />
      <div className="mt-5 border-t border-line pt-4">
        <p className="mb-2 text-sm font-medium">Answered within 24 hours</p>
        <LineChart label="Answered within 24 hours, by month" height={140} max={1} labels={months.map((x) => shortMonth(`${x.m}-01`))} format={whole} tick={whole} series={[{ id: 'rate', label: 'Answered in time', values: months.map((x) => replyRate(x.list) ?? 0), color: seriesColor(1), area: true }]} />
      </div>
    </ChartCard>
  )
}

/** Actions due and finished, month by month. */
export function DeadlineTrend({ w, plans }: Props & { plans: readonly ActionPlan[] }) {
  const months = monthsAhead(addMonths(w.today, -4), 6)
  const due = months.map((m) => plans.filter((p) => p.due.startsWith(m)).length)
  const done = months.map((m) => plans.filter((p) => p.done?.on.startsWith(m)).length)
  const labels = months.map((m) => shortMonth(`${m}-01`))
  return (
    <ChartCard w={w} title="Actions due and finished" note="By month" data={{ head: ['Month', 'Due', 'Finished'], rows: labels.map((l, i) => [l, due[i]!, done[i]!]) }}>
      <GroupedColumns className="h-48" label="Actions due and finished" labels={labels} series={[{ id: 'due', label: 'Due', color: seriesColor(0) }, { id: 'done', label: 'Finished', color: seriesColor(1) }]} values={[due, done]} format={count} />
    </ChartCard>
  )
}

/** Runs per day, by how they ended. */
export function SyncChart({ w, runs }: Props & { runs: readonly IntegrationRun[] }) {
  const days = [...new Set(runs.map((r) => r.startedAt.slice(0, 10)))].sort().slice(-14)
  const of = (day: string, good: boolean) => runs.filter((r) => r.startedAt.startsWith(day) && (r.status === 'success') === good).length
  return (
    <ChartCard w={w} title="Sync history" note="Simulated runs per day" data={{ head: ['Day', 'Success', 'With errors'], rows: days.map((d) => [shortDay(d), of(d, true), of(d, false)]) }}>
      <GroupedColumns className="h-44" label="Runs per day" labels={days.map(shortDay)} series={[{ id: 'good', label: 'Success', color: seriesColor(3) }, { id: 'bad', label: 'With errors', color: seriesColor(1) }]} values={[days.map((d) => of(d, true)), days.map((d) => of(d, false))]} format={count} />
    </ChartCard>
  )
}
