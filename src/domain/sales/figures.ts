import { addDays, addMonths, daysBetween, type IsoDate } from '@/lib/dates'
import { type Campaign, type Connector, type IntegrationRun, type Opportunity, type Review, type SalesSegment, type SalesState, type Seat, type Target, type TargetMetric } from './model'
import { hoursSince, isOpen, isOverdue, productionOf, ratio, weighted, winRate } from './rules'

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

/** The last good run of a connector, and whether its data is a day old or a later run went wrong. */
export function lastSync(runs: readonly IntegrationRun[], connector: Connector, today: IsoDate, villaId = '') {
  const mine = runs.filter((r) => r.connector === connector && (!villaId || r.villaId === villaId)).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  const good = mine.find((r) => r.status !== 'failed')
  return { at: good?.endedAt ?? null, stale: !good || mine[0]?.status === 'failed' || (CONNECTOR_DAYS[connector] ?? 1) < daysBetween(good.startedAt.slice(0, 10), today) }
}
/** Days a feed stays fresh; one when not listed. */
const CONNECTOR_DAYS: Partial<Record<Connector, number>> = { str: 35, pms_write: 30 }

/** The span of days one function space can sell: 08:00 to 22:00. */
export const SPACE_HOURS = 14
/** Sold hours of the spaces in a range of days, overlapping holds counted once. */
export function spaceUse(s: Pick<SalesState, 'spaces' | 'holds'>, from: IsoDate, days: number, villaId = '') {
  const spaces = s.spaces.filter((x) => x.active && (!villaId || x.villaId === villaId))
  let used = 0
  for (const space of spaces)
    for (let d = 0; d < days; d++) {
      const day = addDays(from, d)
      const taken = new Set<number>()
      for (const h of s.holds.filter((x) => x.spaceId === space.id)) for (let hour = 8; hour < 8 + SPACE_HOURS; hour++) if (h.start < `${day}T${String(hour + 1).padStart(2, '0')}:00` && h.end > `${day}T${String(hour).padStart(2, '0')}:00`) taken.add(hour)
      used += taken.size
    }
  return { used, available: spaces.length * days * SPACE_HOURS, rate: ratio(used, spaces.length * days * SPACE_HOURS) }
}

/** Market indices for one property and month against its comp set; null without a report. */
export function marketIndices(own: { occupancy: number; adr: number }, comp: { occupancy: number; adr: number } | undefined) {
  if (!comp?.occupancy || !comp.adr) return null
  const mpi = (own.occupancy / comp.occupancy) * 100
  const ari = (own.adr / comp.adr) * 100
  return { mpi, ari, rgi: (mpi * ari) / 100 }
}

export const SALES_PERIOD = { day: 'Today', month: 'This month', last: 'Last month', year: 'This year', next: 'Next 90 days' } as const
export type SalesPeriod = keyof typeof SALES_PERIOD
export const periodOf = (v: string): SalesPeriod => (v in SALES_PERIOD ? (v as SalesPeriod) : 'month')
/** The first and last month (YYYY-MM) of a period; production and targets are kept by month, so today reads the running month. */
export function monthsOf(period: SalesPeriod, today: IsoDate): { from: string; to: string } {
  const now = today.slice(0, 7)
  if (period === 'year') return { from: `${now.slice(0, 4)}-01`, to: now }
  if (period === 'next') return { from: now, to: addDays(today, 89).slice(0, 7) }
  const month = period === 'last' ? addMonths(`${now}-01`, -1).slice(0, 7) : now
  return { from: month, to: month }
}

type Records = Pick<SalesState, 'accounts' | 'production' | 'activities' | 'opportunities' | 'targets' | 'settings'>
/**
 * A target of one month. A broad target and its split by property or segment describe the same money,
 * so the broad one wins and the split only adds up when nobody set the broad one.
 */
export function targetOf(targets: readonly Target[], seatId: string, metric: TargetMetric, month: string, villaId = '', segment: Target['segment'] = ''): number {
  const mine = targets.filter((t) => t.seatId === seatId && t.metric === metric && t.month === month && (!villaId || t.villaId === villaId) && (!segment || t.segment === segment))
  const exact = mine.filter((t) => t.villaId === villaId && t.segment === segment)
  if (exact.length > 0) return sum(exact.map((t) => t.amount))
  const villas = [...new Set(mine.map((t) => t.villaId).filter(Boolean))]
  return sum((villaId ? [villaId] : villas).map((v) => {
    const here = mine.filter((t) => t.villaId === v)
    const whole = here.filter((t) => t.segment === segment)
    return sum((whole.length > 0 ? whole : here).map((t) => t.amount))
  }))
}

export type Figure = { actual: number; target: number }

/** What one salesperson did in a run of months, against their targets. Room nights count for the account's owner today. */
export function scoreOf(s: Records, seatId: string, months: { from: string; to: string }, today: IsoDate) {
  const inside = (at: string) => at.slice(0, 7) >= months.from && at.slice(0, 7) <= months.to
  const span = [...new Set(s.targets.map((t) => t.month))].filter(inside)
  const target = (metric: TargetMetric) => sum(span.map((month) => targetOf(s.targets, seatId, metric, month)))
  const accounts = s.accounts.filter((a) => a.ownerId === seatId)
  const made = accounts.map((a) => productionOf(a.id, s.production, months.from, months.to))
  const deals = s.opportunities.filter((o) => o.ownerId === seatId)
  const mine = s.activities.filter((a) => a.ownerId === seatId)
  const figures: Record<TargetMetric, Figure> = {
    room_nights: { actual: sum(made.map((m) => m.roomNights)), target: target('room_nights') },
    revenue: { actual: sum(made.map((m) => m.revenue)), target: target('revenue') },
    calls: { actual: mine.filter((a) => a.type === 'call' && a.doneAt && inside(a.at)).length, target: target('calls') },
    new_accounts: { actual: accounts.filter((a) => inside(a.createdOn)).length, target: target('new_accounts') },
  }
  return {
    ...figures,
    seatId,
    forecast: sum(deals.filter(isOpen).map((o) => weighted(o, s.settings))),
    winRate: winRate(deals, today).rate,
    overdue: mine.filter((a) => isOverdue(a, today)).length,
    dealsOpened: mine.filter((a) => a.outcome === 'opportunity' && inside(a.at)).length,
    done: mine.filter((a) => a.doneAt && inside(a.at)).length,
  }
}
export type Score = ReturnType<typeof scoreOf>
export const totalOf = (scores: readonly Score[], metric: TargetMetric): Figure => ({ actual: sum(scores.map((x) => x[metric].actual)), target: sum(scores.map((x) => x[metric].target)) })
/** People who carry accounts and targets. */
export const sellers = (seats: readonly Seat[]) => seats.filter((x) => x.active && (x.position === 'sales_executive' || x.position === 'sales_manager'))

/** A campaign's spend and what it brought; ROAS only for bookings, since a lead earns nothing yet. */
export function campaignFigures(c: Campaign, s: Pick<SalesState, 'opportunities'>) {
  const total = (key: 'spend' | 'clicks' | 'sessions' | 'starts' | 'bookings' | 'revenue') => sum(c.results.map((r) => r[key]))
  const spend = total('spend')
  const revenue = total('revenue')
  const pipeline = sum(s.opportunities.filter((o) => c.leadIds.includes(o.accountId) && o.stage !== 'lost').map((o) => o.value))
  return { spend, revenue, clicks: total('clicks'), sessions: total('sessions'), starts: total('starts'), bookings: total('bookings'), pipeline, roas: c.objective === 'booking' ? ratio(revenue, spend) : null }
}

/** Calls that opened a deal over the finished calls of the 30 days before each day, eight weeks back. */
export const callConversion = (activities: SalesState['activities'], today: IsoDate) =>
  Array.from({ length: 8 }, (_, i) => addDays(today, (i - 7) * 7)).map((day) => {
    const calls = activities.filter((a) => a.type === 'call' && a.doneAt && a.at.slice(0, 10) <= day && a.at.slice(0, 10) > addDays(day, -30))
    const deals = calls.filter((a) => a.outcome === 'opportunity').length
    return { day, calls: calls.length, deals, rate: ratio(deals, calls.length) }
  })

/** The 90-day win rate at six points a month apart. */
export const winRateTrend = (deals: readonly Opportunity[], today: IsoDate) =>
  Array.from({ length: 6 }, (_, i) => addMonths(today, i - 5)).map((day) => ({ day, ...winRate(deals.filter((o) => (o.closedOn ?? '') <= day), day) }))

/** Hours until a reply counts as late, and until a repair does. */
export const REPLY_HOURS = 24
/** Share of reviews answered inside a day; null without reviews. */
export const replyRate = (reviews: readonly Review[]) => ratio(reviews.filter((r) => r.reply && hoursSince(r.at, r.reply.at) <= REPLY_HOURS).length, reviews.length)

/** Production by property and segment for a run of months. */
export function productionLines(s: Pick<SalesState, 'accounts' | 'production'>, months: { from: string; to: string }) {
  const lines = new Map<string, { villaId: string; segment: SalesSegment; roomNights: number; revenue: number }>()
  for (const p of s.production) {
    const segment = s.accounts.find((a) => a.id === p.accountId)?.segment
    if (!segment || p.month < months.from || p.month > months.to) continue
    const key = `${p.villaId}|${segment}`
    const line = lines.get(key) ?? { villaId: p.villaId, segment, roomNights: 0, revenue: 0 }
    line.roomNights += p.roomNights
    line.revenue += p.revenue
    lines.set(key, line)
  }
  return [...lines.values()].sort((a, b) => b.revenue - a.revenue)
}

/** The next day a schedule would run. */
export function nextRun(frequency: 'daily' | 'weekly' | 'monthly', today: IsoDate): IsoDate {
  if (frequency === 'daily') return addDays(today, 1)
  if (frequency === 'monthly') return addMonths(`${today.slice(0, 7)}-01`, 1)
  const day = new Date(`${today}T00:00:00Z`).getUTCDay()
  return addDays(today, (8 - day) % 7 || 7)
}

/** Rows of a CSV text: quoted cells, doubled quotes, commas or semicolons, blank lines dropped. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '')
  const head = clean.split(/\r?\n/, 1)[0] ?? ''
  const comma = head.split(';').length > head.split(',').length ? ';' : ','
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  const endCell = () => {
    rows.at(-1)!.push(cell.trim())
    cell = ''
  }
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]!
    if (quoted) {
      if (c !== '"') cell += c
      else if (clean[i + 1] === '"') cell += clean[++i]
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === comma) endCell()
    else if (c === '\n') {
      endCell()
      rows.push([])
    } else if (c !== '\r') cell += c
  }
  endCell()
  return rows.filter((r) => r.some(Boolean))
}
