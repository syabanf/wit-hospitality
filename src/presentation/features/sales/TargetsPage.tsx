import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { Upload } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { scoreOf, sellers, targetOf } from '@/domain/sales/figures'
import { METRIC, SEGMENT, type SalesSegment, type Target, type TargetMetric } from '@/domain/sales/model'
import { shortMonth } from '@/lib/dates'
import { count, moneyCompact, percent } from '@/lib/format'
import { GroupedColumns } from '../../charts/GroupedColumns'
import { seriesColor } from '../../charts/colors'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { StatTile } from '../../ui/StatTile'
import { Tabs } from '../../ui/Tabs'
import { ChartCard } from './ChartCard'
import { SalesPage } from './kit'
import { options, ownerOptions, useFilters, villaOptions, type SalesAct } from './useSales'

interface Row {
  id: string
  name: string
  seatId: string
  villaId: string
  /** What happened in a month. */
  actual: (month: string) => number
}
const monthsOfYear = (year: number) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
const show = (metric: TargetMetric) => (metric === 'revenue' ? moneyCompact : count)
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

/** S33: monthly targets per salesperson and each property's budget, with what came in under each month. */
export default function TargetsPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const now = Number(w.today.slice(0, 4))
        const year = Number(f.get('year')) || now
        const metric = METRIC.keys.find((m) => m === f.get('metric')) ?? 'room_nights'
        const villaId = f.get('villa')
        const segment = f.get('segment') as SalesSegment | ''
        const compare = f.get('compare') === '1'
        const cut = scoped(w, villaId, segment)
        const people: Row[] = sellers(w.seats)
          .filter((s) => !f.get('owner') || s.id === f.get('owner'))
          .map((s) => ({ id: s.id, name: s.name, seatId: s.id, villaId, actual: (m) => scoreOf(cut, s.id, { from: m, to: m }, w.today)[metric].actual }))
        const budget: Row[] = metric === 'calls' || metric === 'new_accounts' ? [] : w.catalog.villas.filter((v) => !villaId || v.id === villaId).map((v) => ({
          id: `budget-${v.id}`, name: v.name, seatId: '', villaId: v.id,
          actual: (m) => sum(cut.production.filter((p) => p.villaId === v.id && p.month === m).map((p) => (metric === 'revenue' ? p.revenue : p.roomNights))),
        }))
        const amount = (r: Row, m: string) => targetOf(w.targets, r.seatId, metric, m, r.villaId, segment)
        const month = w.today.slice(0, 7)
        const months = monthsOfYear(year)
        const [target, made] = [sum(people.map((r) => amount(r, month))), sum(people.map((r) => r.actual(month)))]
        const grid = { w, act, year, metric, segment, compare, amount }
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="no-scrollbar max-w-full overflow-x-auto">
                <Tabs label="Metric" value={metric} onChange={(m) => f.set({ metric: m })} options={METRIC.keys.map((m) => ({ value: m, label: METRIC.map[m] }))} />
              </div>
              <Select compact tone="card" aria-label="Year" value={String(year)} options={[now - 1, now, now + 1].map((y) => ({ value: String(y), label: String(y) }))} onChange={(e) => f.set({ year: e.target.value })} />
              <Select compact tone="card" aria-label="Property" value={villaId} options={villaOptions(w, 'All properties')} onChange={(e) => f.set({ villa: e.target.value })} />
              <Select compact tone="card" aria-label="Segment" value={segment} options={options(SEGMENT.map, 'All segments')} onChange={(e) => f.set({ segment: e.target.value })} />
              <Select compact tone="card" aria-label="Salesperson" value={f.get('owner')} options={ownerOptions(w, 'Whole team')} onChange={(e) => f.set({ owner: e.target.value })} />
              <Button variant="card" size="sm" aria-pressed={compare} onClick={() => f.set({ compare: compare ? '' : '1' })}>{compare ? 'Hide last year' : 'Compare with last year'}</Button>
              {w.may('importLeads') && <Link to="/sales/import?type=budget" className={buttonStyles({ variant: 'card', size: 'sm', className: 'ml-auto' })}><Upload aria-hidden className="size-3.5" /> Import a sheet</Link>}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatTile label={`Target, ${year}`} value={show(metric)(sum(people.flatMap((r) => months.map((m) => amount(r, m)))))} hint={METRIC.map[metric]} />
              <StatTile label="This month so far" value={show(metric)(made)} hint={`of ${show(metric)(target)}`} />
              <StatTile label="Achieved this month" value={target ? percent(made / target, { digits: 0 }) : 'N/A'} hint={target ? undefined : 'No target set'} />
            </div>
            <Grid key={`people-${JSON.stringify([year, metric, villaId, segment, f.get('owner')])}`} {...grid} title="Salespeople" rows={people} />
            {budget.length > 0 && !f.get('owner') && <Grid key={`budget-${JSON.stringify([year, metric, villaId, segment])}`} {...grid} title="Property budget" rows={budget} />}
            <TargetChart w={w} metric={metric} months={months} rows={people} amount={amount} />
          </div>
        )
      }}
    </SalesPage>
  )
}

/** The records of one property and segment, for the figures under each target. */
function scoped(w: SalesWorkspace, villaId: string, segment: string): SalesWorkspace {
  if (!villaId && !segment) return w
  const accounts = w.accounts.filter((a) => !segment || a.segment === segment)
  const ids = new Set(accounts.map((a) => a.id))
  return { ...w, accounts: accounts.filter((a) => !villaId || a.villaId === villaId || w.production.some((p) => p.accountId === a.id && p.villaId === villaId)), production: w.production.filter((p) => ids.has(p.accountId) && (!villaId || p.villaId === villaId)), activities: w.activities.filter((a) => ids.has(a.accountId) && (!villaId || w.accounts.find((x) => x.id === a.accountId)?.villaId === villaId)) }
}

/** Opens the wide grid on the running month, with the names still in view. */
const showMonth = (th: HTMLTableCellElement | null) => th?.closest('.overflow-x-auto')?.scrollTo({ left: th.offsetLeft - 240 })

interface GridProps {
  w: SalesWorkspace
  act: SalesAct
  year: number
  metric: TargetMetric
  segment: SalesSegment | ''
  compare: boolean
  amount: (r: Row, month: string) => number
  title: string
  rows: readonly Row[]
}

function Grid({ w, act, year, metric, segment, compare, amount, title, rows }: GridProps) {
  const months = monthsOfYear(year)
  const format = show(metric)
  const may = w.may('saveTargets')
  const key = `targets-${title}`

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    // Only what changed: a cell left empty clears its target.
    const targets: Target[] = rows
      .flatMap((r) => months.map((month) => ({ row: r, month, amount: Number(data.get(`${r.id}|${month}`) || 0) })))
      .filter((t) => t.amount !== amount(t.row, t.month))
      .map((t) => ({ month: t.month, seatId: t.row.seatId, metric, amount: t.amount, villaId: t.row.villaId, segment }))
    if (targets.length > 0) void act.run('saveTargets', { targets }, 'Targets saved', key)
  }
  return (
    <form onSubmit={onSubmit}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {may && <Button type="submit" variant="accent" size="sm" loading={act.busy === key}>Save targets</Button>}
      </div>
      <Card className="overflow-x-auto p-0!">
        <table className="w-full min-w-[80rem] border-collapse text-sm" aria-label={`${title}: ${METRIC.map[metric]} targets, ${year}`}>
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th scope="col" className="sticky left-0 z-10 bg-card px-4 py-3 font-medium">{title === 'Salespeople' ? 'Salesperson' : 'Property'}</th>
              {months.map((m) => <th key={m} ref={m === w.today.slice(0, 7) ? showMonth : undefined} scope="col" className="px-1.5 py-3 font-medium">{shortMonth(`${m}-01`)}</th>)}
              <th scope="col" className="px-4 py-3 text-right font-medium">Year</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const actual = months.map((m) => (m <= w.today.slice(0, 7) ? r.actual(m) : null))
              const total = sum(months.map((m) => amount(r, m)))
              const made = sum(actual.map((v) => v ?? 0))
              return (
                <tr key={r.id}>
                  <th scope="row" className="sticky left-0 z-10 bg-card px-4 py-3 text-left font-medium whitespace-nowrap">{r.name}</th>
                  {months.map((m, i) => (
                    <td key={m} className="px-1.5 py-3 align-top">
                      {may ? <Input name={`${r.id}|${m}`} type="number" min={0} step="any" inputMode="numeric" aria-label={`${r.name}, ${shortMonth(`${m}-01`)}`} defaultValue={amount(r, m) || ''} className="h-10 min-w-20" /> : <span className="tabular">{format(amount(r, m))}</span>}
                      {actual[i] !== null && <span className="mt-1 block text-xs text-muted tabular">{format(actual[i]!)} made</span>}
                      {compare && <span className="mt-0.5 block text-xs text-muted tabular">{format(amount(r, m.replace(String(year), String(year - 1))))} in {year - 1}</span>}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-right font-semibold tabular">
                    {format(total)}
                    <span className="block text-xs font-normal text-muted">{format(made)} made{total > 0 && `, ${percent(made / total, { digits: 0 })}`}</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>
    </form>
  )
}

/** K13: one metric, target against actual, month by month. */
function TargetChart({ w, metric, months, rows, amount }: { w: SalesWorkspace; metric: TargetMetric; months: readonly string[]; rows: readonly Row[]; amount: (r: Row, month: string) => number }) {
  const shown = months.filter((m) => m <= w.today.slice(0, 7)).slice(-6)
  const target = shown.map((m) => sum(rows.map((r) => amount(r, m))))
  const actual = shown.map((m) => sum(rows.map((r) => r.actual(m))))
  const labels = shown.map((m) => shortMonth(`${m}-01`))
  const format = show(metric)
  return (
    <ChartCard w={w} feed={metric === 'calls' || metric === 'new_accounts' ? undefined : 'pms_read'} title={`${METRIC.map[metric]}: target and actual`} note="Salespeople in this view, last six months" data={{ head: ['Month', 'Target', 'Actual', 'Achieved'], rows: labels.map((l, i) => [l, format(target[i]!), format(actual[i]!), target[i] ? percent(actual[i]! / target[i]!, { digits: 0 }) : 'N/A']) }}>
      <GroupedColumns className="h-56" label={`${METRIC.map[metric]}, target and actual`} labels={labels} series={[{ id: 'actual', label: 'Actual', color: seriesColor(1) }, { id: 'target', label: 'Target', color: seriesColor(0) }]} values={[actual, target]} format={format} />
    </ChartCard>
  )
}
