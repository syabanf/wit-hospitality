import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { spaceUse } from '@/domain/sales/figures'
import { GROUP_STATUS, type SpaceHold } from '@/domain/sales/model'
import { isLiveGroup } from '@/domain/sales/rules'
import { addDays, eachDay, fullDay, shortDay, shortWeekday, startOfWeek, weekdayIndex } from '@/lib/dates'
import { cn } from '@/lib/cn'
import { count, percent } from '@/lib/format'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { StatTile } from '../../ui/StatTile'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { when } from '../relations/shared'
import { DialogButton, RowButtons } from './actions'
import { ChartCard } from './ChartCard'
import { EditHold } from './holds'
import { BarList, CommandButton, CommandForm, SalesPage, SalesTable } from './kit'
import { GROUP_TONE, useFilters, villaOptions, type SalesAct } from './useSales'

const HOURS = [8, 10, 12, 14, 16, 18, 20]
const DAYS = 14
const isWeekend = (iso: string) => weekdayIndex(iso) >= 5
const clock = (h: number) => `${String(h).padStart(2, '0')}:00`
interface Slot {
  key: string
  start: string
  end: string
  /** The first line of the column heading, and the second. */
  head: [string, string]
  mark?: boolean
}

/** S16: who holds which function space, by the hour of one day or over two weeks. */
export default function DiaryPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const week = f.get('view') === 'weeks'
        const date = /^\d{4}-\d{2}-\d{2}$/.test(f.get('date')) ? f.get('date') : w.today
        const from = week ? startOfWeek(date) : date
        const days = week ? eachDay(from, addDays(from, DAYS - 1)) : [date]
        const slots: Slot[] = week
          ? days.map((d) => ({ key: d, start: `${d}T00:00`, end: `${d}T23:59`, head: [shortWeekday(d), String(Number(d.slice(8)))], mark: isWeekend(d) }))
          : HOURS.map((h) => ({ key: clock(h), start: `${date}T${clock(h)}`, end: `${date}T${clock(h + 2)}`, head: [clock(h), `to ${clock(h + 2)}`] }))
        const inScope = w.spaces.filter((s) => s.active && (!f.get('villa') || s.villaId === f.get('villa')))
        const spaces = inScope.filter((s) => !f.get('space') || s.id === f.get('space'))
        const groupOf = (id: string) => w.groups.find((g) => g.id === id)
        const kindOf = (h: SpaceHold) => (['definite', 'actualized'].includes(groupOf(h.groupId)?.status ?? '') ? 'definite' : 'tentative')
        const holds = w.holds.filter((h) => spaces.some((s) => s.id === h.spaceId) && (!f.get('hold') || kindOf(h) === f.get('hold'))).sort((a, b) => a.start.localeCompare(b.start))
        const seen = holds.filter((h) => h.start < slots.at(-1)!.end && h.end > slots[0]!.start)
        const on = (spaceId: string, slot: Slot) => seen.filter((h) => h.spaceId === spaceId && h.start < slot.end && h.end > slot.start)
        // A space another team holds still shows as taken, without the client's name.
        const nameOf = (id: string) => groupOf(id)?.name ?? 'Taken'
        const use = spaceUse(w, from, days.length, f.get('villa'))
        const step = week ? DAYS : 1
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatTile label="Available spaces" value={spaces.filter((s) => slots.some((slot) => on(s.id, slot).length === 0)).length} hint={`Of ${spaces.length}, with time left ${week ? 'in these weeks' : 'that day'}`} />
              <StatTile label="Tentative holds" value={seen.filter((h) => kindOf(h) === 'tentative').length} hint="End on their option date" active={f.get('hold') === 'tentative'} onClick={() => f.set({ hold: f.get('hold') === 'tentative' ? '' : 'tentative' })} />
              <StatTile label="Space use" value={use.rate === null ? 'N/A' : percent(use.rate, { digits: 0 })} hint={`${count(use.used)} of ${count(use.available)} hours`} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Tabs label="Diary view" value={week ? 'weeks' : 'day'} onChange={(v) => f.set({ view: v === 'day' ? '' : v })} options={[{ value: 'day', label: 'Day' }, { value: 'weeks', label: 'Two weeks' }]} />
              <Button size="icon" variant="card" aria-label="Back" onClick={() => f.set({ date: addDays(from, -step) })}>
                <ChevronLeft aria-hidden className="size-4" />
              </Button>
              <Input aria-label="Date" type="date" className="h-10" value={date} onChange={(e) => f.set({ date: e.target.value })} />
              <Button size="icon" variant="card" aria-label="Ahead" onClick={() => f.set({ date: addDays(from, step) })}>
                <ChevronRight aria-hidden className="size-4" />
              </Button>
              <Select compact tone="card" aria-label="Property" value={f.get('villa')} options={villaOptions(w, 'All properties')} onChange={(e) => f.set({ villa: e.target.value, space: '' })} />
              <Select compact tone="card" aria-label="Function space" value={f.get('space')} options={[{ value: '', label: 'All spaces' }, ...inScope.map((s) => ({ value: s.id, label: s.name }))]} onChange={(e) => f.set({ space: e.target.value })} />
              <Select compact tone="card" aria-label="Hold status" value={f.get('hold')} options={[{ value: '', label: 'Any hold' }, { value: 'tentative', label: 'Tentative' }, { value: 'definite', label: 'Definite' }]} onChange={(e) => f.set({ hold: e.target.value })} />
              {w.may('holdSpace') && (
                <div className="ml-auto">
                  <DialogButton title="Hold a space" label="Hold space" size="md" variant="accent" icon={<Plus aria-hidden className="size-4" />}>
                    {(close) => <HoldForm w={w} act={act} date={date} close={close} />}
                  </DialogButton>
                </div>
              )}
            </div>
            {spaces.length === 0 ? <EmptyState title="No function space">Add spaces in Sales settings.</EmptyState> : (
              <Card className="hidden overflow-x-auto p-0 md:block">
                <table className="w-full min-w-[60rem] table-fixed border-collapse text-sm" aria-label={week ? 'Function diary, two weeks' : `Function diary, ${fullDay(date)}`}>
                  <thead>
                    <tr className="border-b border-line">
                      <th scope="col" className="w-44 px-4 py-3 text-left font-medium">Space</th>
                      {slots.map((s) => (
                        <th key={s.key} scope="col" className={cn('py-2 text-center text-xs font-medium', s.key === w.today ? 'text-accent-text' : 'text-muted', s.mark && 'bg-raised')}>
                          {s.head[0]}
                          <span className="block tabular">{s.head[1]}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {spaces.map((s) => (
                      <tr key={s.id}>
                        <th scope="row" className="px-4 py-3 text-left font-medium">
                          {s.name}
                          <span className="block text-xs font-normal text-muted">{w.villaName(s.villaId)}, up to {s.capacity}</span>
                        </th>
                        {slots.map((slot, i) => (
                          <td key={slot.key} className={cn('h-14 p-0.5 align-top', slot.mark && 'bg-raised')}>
                            {on(s.id, slot).length === 0 && !week && <span className="block px-1.5 py-1 text-xs text-muted">Free</span>}
                            {on(s.id, slot).map((h) => {
                              const g = groupOf(h.groupId)
                              const look = cn('block h-full truncate rounded-md px-1.5 py-1 text-xs font-medium', kindOf(h) === 'definite' ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning')
                              const title = `${nameOf(h.groupId)}, ${when(h.start)} to ${when(h.end)}`
                              const text = i === 0 || h.start >= slot.start ? nameOf(h.groupId) : ' '
                              return g ? <Link key={h.id} to={`/sales/groups/${g.id}/space`} title={title} aria-label={title} className={look}>{text}</Link> : <span key={h.id} title={title} className={look}>{text}</span>
                            })}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
            <SalesTable
              label="Holds"
              f={f}
              today={w.today}
              rows={holds}
              total={w.holds.length}
              exportName="function-holds"
              part="groups"
              rowKey={(h) => h.id}
              href={(h) => (groupOf(h.groupId) ? `/sales/groups/${h.groupId}/space` : '/sales/diary')}
              empty={<EmptyState title="Every space is free">Hold one with the button above.</EmptyState>}
              actions={(h) =>
                groupOf(h.groupId) && isLiveGroup(groupOf(h.groupId)!) && (
                  <RowButtons>
                    <EditHold act={act} hold={h} />
                    <CommandButton act={act} command="releaseSpace" id={h.id} input={{ id: h.id }} size="sm" variant="soft" done="Space released">Release</CommandButton>
                  </RowButtons>
                )
              }
              columns={[
                { key: 'space', header: 'Space', value: (h) => w.spaces.find((s) => s.id === h.spaceId)?.name, cell: (h) => w.spaces.find((s) => s.id === h.spaceId)?.name },
                { key: 'capacity', header: 'Capacity', align: 'right', value: (h) => w.spaces.find((s) => s.id === h.spaceId)?.capacity, cell: (h) => w.spaces.find((s) => s.id === h.spaceId)?.capacity, hide: 'lg' },
                { key: 'start', header: 'Start', value: (h) => h.start, cell: (h) => when(h.start) },
                { key: 'end', header: 'End', value: (h) => h.end, cell: (h) => when(h.end) },
                { key: 'group', header: 'Group', value: (h) => nameOf(h.groupId), cell: (h) => nameOf(h.groupId) },
                { key: 'status', header: 'Hold', value: kindOf, cell: (h) => { const g = groupOf(h.groupId); return g ? <StatusPill tone={GROUP_TONE[g.status]}>{GROUP_STATUS.map[g.status]}</StatusPill> : 'Another team' } },
                { key: 'option', header: 'Option date', value: (h) => groupOf(h.groupId)?.optionDate, cell: (h) => { const d = groupOf(h.groupId)?.optionDate; return d ? shortDay(d) : 'None' }, hide: 'lg' },
                { key: 'owner', header: 'Owner', value: (h) => w.seatName(groupOf(h.groupId)?.ownerId ?? null), cell: (h) => w.seatName(groupOf(h.groupId)?.ownerId ?? null), hide: 'xl' },
              ]}
            />
            <SpaceUseChart w={w} from={from} days={days.length} spaces={spaces} />
          </div>
        )
      }}
    </SalesPage>
  )
}

/** K16: hours taken per space over the days on screen. */
function SpaceUseChart({ w, from, days, spaces }: { w: SalesWorkspace; from: string; days: number; spaces: SalesWorkspace['spaces'] }) {
  const rows = spaces.map((s) => ({ s, use: spaceUse({ spaces: [s], holds: w.holds }, from, days) }))
  return (
    <ChartCard w={w} title="Function space use" note={`Hours taken from ${fullDay(from)}, ${days === 1 ? 'one day' : `${days} days`}, 08:00 to 22:00. Overlapping holds count once`} data={{ head: ['Space', 'Hours taken', 'Hours open'], rows: rows.map(({ s, use }) => [s.name, use.used, use.available]) }}>
      <BarList label="Function space use" format={count} top={rows[0]?.use.available} rows={rows.map(({ s, use }) => ({ id: s.id, label: s.name, value: use.used, note: `of ${use.available} hours` }))} />
    </ChartCard>
  )
}

function HoldForm({ w, act, date, close }: { w: SalesWorkspace; act: SalesAct; date: string; close: () => void }) {
  const groups = w.groups.filter((g) => isLiveGroup(g) && g.status !== 'actualized')
  return (
    <CommandForm
      act={act}
      command="holdSpace"
      submit="Hold"
      done="Space held"
      onDone={close}
      fields={[
        { name: 'groupId', label: 'Group', type: 'select', options: groups.map((g) => ({ value: g.id, label: `${g.name}, ${w.villaName(g.villaId)}` })), hint: 'A tentative hold ends on the group’s option date.' },
        { name: 'spaceId', label: 'Function space', type: 'select', options: w.spaces.filter((s) => s.active).map((s) => ({ value: s.id, label: `${s.name}, ${w.villaName(s.villaId)}, up to ${s.capacity}` })) },
        { name: 'start', label: 'Start', type: 'datetime-local', value: `${date}T09:00` },
        { name: 'end', label: 'End', type: 'datetime-local', value: `${date}T17:00` },
        { name: 'pax', label: 'People', type: 'number' },
      ]}
      input={(v) => ({ groupId: v.text('groupId'), spaceId: v.text('spaceId'), start: v.text('start'), end: v.text('end'), pax: v.num('pax') })}
    />
  )
}
