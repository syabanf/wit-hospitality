import { Link, useNavigate } from 'react-router'
import { CalendarRange, Plus } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { spaceUse } from '@/domain/sales/figures'
import { GROUP_STATUS, type SalesGroup } from '@/domain/sales/model'
import { groupTasks, groupValue, isLiveGroup, received } from '@/domain/sales/rules'
import { addDays, daysBetween, fullDay, shortDay } from '@/lib/dates'
import { count, moneyCompact, percent } from '@/lib/format'
import { StatusPill, Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Input } from '../../ui/Field'
import { PageBar } from '../../ui/PageBar'
import { StatTile } from '../../ui/StatTile'
import { ChartCard } from './ChartCard'
import { BarList, CommandForm, Panel, SalesPage, SalesTable } from './kit'
import { groupFields, readGroup } from './recordFields'
import { GroupActions } from './records'
import { DeadlineChart } from './salesCharts'
import { accountOptions, GROUP_TONE, ownerOptions, useFilters, villaOptions, type SalesAct } from './useSales'
import { useSubPage } from '../../hooks/useSubPage'

/** S13: groups, meetings and weddings, with the next deadline of each. */
export default function GroupsPage() {
  const f = useFilters()
  const { sub } = useSubPage('/sales/groups')
  const navigate = useNavigate()
  return (
    <SalesPage>
      {(w, act) => {
        const from = f.get('from')
        const to = f.get('to')
        const base = w.groups.filter(
          (g) =>
            (!f.get('villa') || g.villaId === f.get('villa')) &&
            (!f.get('owner') || g.ownerId === f.get('owner')) &&
            (!from || g.end.slice(0, 10) >= from) &&
            (!to || g.start.slice(0, 10) <= to) &&
            (!f.get('q') || `${g.name} ${g.code} ${w.accountName(g.accountId)}`.toLowerCase().includes(f.get('q').toLowerCase())),
        )
        const status = f.get('status')
        const rows = base.filter((g) => !status || g.status === status)
        const live = base.filter(isLiveGroup)
        const next = (g: SalesGroup) => (isLiveGroup(g) ? groupTasks(g, w.settings).find((x) => !x.done) : undefined)
        const tasks = live.flatMap((g) => groupTasks(g, w.settings).filter((x) => !x.done).map((task) => ({ g, task })))
        const soon = tasks.filter(({ task }) => daysBetween(w.today, task.due) <= 14).sort((a, b) => a.task.due.localeCompare(b.task.due))
        const beoDue = (g: SalesGroup) => groupTasks(g, w.settings).find((x) => x.id === 'beo')!.due
        const deposit = (g: SalesGroup) => (g.payments.length === 0 ? 'None' : received(g) >= g.payments[0]!.amount ? 'Paid' : g.payments[0]!.due < w.today ? 'Late' : 'Open')
        const use = spaceUse(w, w.today, 30, f.get('villa'))
        const statuses = GROUP_STATUS.keys.filter((s) => base.some((g) => g.status === s))
        if (sub === 'new' && w.may('createGroup'))
          return (
            <>
              <PageBar fallback="/sales/groups" label="Groups" />
              <Panel title="New group enquiry" className="mb-4">
                <GroupForm key={f.get('deal')} w={w} act={act} dealId={f.get('deal')} onDone={(id) => navigate(`/sales/groups/${id}`)} />
              </Panel>
            </>
          )
        return (
          <>
            <div className="mb-4 flex flex-wrap justify-end gap-2">
              <Link to="/sales/diary" className={buttonStyles({ variant: 'card' })}>
                <CalendarRange aria-hidden className="size-4" /> Function diary
              </Link>
              {w.may('createGroup') && (
                <Link to="/sales/groups/new" className={buttonStyles({ variant: 'accent' })}>
                  <Plus aria-hidden className="size-4" /> New enquiry
                </Link>
              )}
            </div>
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {(['enquiry', 'tentative', 'definite'] as const).map((s) => (
                <StatTile key={s} label={GROUP_STATUS.map[s]} value={base.filter((g) => g.status === s).length} hint={moneyCompact(base.filter((g) => g.status === s).reduce((n, g) => n + groupValue(g), 0))} active={status === s} onClick={() => f.set({ status: status === s ? '' : s })} />
              ))}
              <StatTile label="Upcoming BEO" value={tasks.filter(({ task }) => task.id === 'beo' && task.due <= addDays(w.today, 14)).length} hint="To sign within 14 days" />
            </div>
            <SalesTable
              label="Groups"
              f={f}
              today={w.today}
              rows={rows}
              total={w.groups.length}
              search="Event or company"
              exportName="sales-groups"
              part="groups"
              rowKey={(g) => g.id}
              href={(g) => `/sales/groups/${g.id}`}
              defaultSort={{ key: 'start', dir: 'asc' }}
              chips={[{ value: '', label: 'All', count: base.length }, ...GROUP_STATUS.keys.map((s) => ({ value: s as string, label: GROUP_STATUS.map[s], count: base.filter((g) => g.status === s).length }))]}
              selects={[
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
                { name: 'owner', label: 'Owner', options: ownerOptions(w, 'All owners') },
              ]}
              extra={
                <>
                  <Input aria-label="Events from" type="date" value={from} onChange={(e) => f.set({ from: e.target.value })} className="h-10" />
                  <Input aria-label="Events until" type="date" value={to} onChange={(e) => f.set({ to: e.target.value })} className="h-10" />
                </>
              }
              actions={(g) => <GroupActions act={act} row={g} />}
              columns={[
                { key: 'code', header: 'ID', value: (g) => g.code, cell: (g) => <span className="font-mono text-xs">{g.code}</span> },
                { key: 'name', header: 'Event', value: (g) => g.name, cell: (g) => <>{g.name} <span className="block text-xs font-normal text-muted">{w.accountName(g.accountId)}</span></> },
                { key: 'villa', header: 'Property', value: (g) => w.villaName(g.villaId), cell: (g) => w.villaName(g.villaId), hide: 'lg' },
                { key: 'start', header: 'Start to end', value: (g) => g.start, cell: (g) => <span className="whitespace-nowrap">{shortDay(g.start.slice(0, 10))} to {fullDay(g.end.slice(0, 10))}</span> },
                { key: 'pax', header: 'People', align: 'right', value: (g) => g.pax, cell: (g) => count(g.pax) },
                { key: 'rooms', header: 'Rooms', align: 'right', value: (g) => g.rooms, cell: (g) => g.rooms || 'None', hide: 'lg' },
                { key: 'value', header: 'Value', align: 'right', value: groupValue, cell: (g) => moneyCompact(groupValue(g)), total: moneyCompact },
                { key: 'status', header: 'Status', value: (g) => GROUP_STATUS.map[g.status], cell: (g) => <StatusPill tone={GROUP_TONE[g.status]}>{GROUP_STATUS.map[g.status]}</StatusPill> },
                { key: 'option', header: 'Option date', value: (g) => g.optionDate, cell: (g) => (g.optionDate ? shortDay(g.optionDate) : 'None'), hide: 'xl' },
                { key: 'beo', header: 'BEO due', value: beoDue, cell: (g) => (g.beo?.signed ? 'Signed' : shortDay(beoDue(g))), hide: 'xl' },
                { key: 'deposit', header: 'Deposit', value: deposit, cell: (g) => <Tag tone={deposit(g) === 'Paid' ? 'success' : deposit(g) === 'Late' ? 'accent' : 'neutral'}>{deposit(g)}</Tag>, hide: 'xl' },
                { key: 'next', header: 'Next step', value: (g) => next(g)?.due, cell: (g) => { const n = next(g); return n ? `${n.label}, ${shortDay(n.due)}` : 'None' }, hide: 'xl' },
                { key: 'owner', header: 'Owner', value: (g) => w.seatName(g.ownerId), cell: (g) => w.seatName(g.ownerId), hide: 'xl' },
              ]}
            />
            <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
              <ChartCard w={w} title="Groups by status and space use" note="Groups in this view; space use covers the next 30 days, 08:00 to 22:00" data={{ head: ['Status', 'Groups', 'Value'], rows: statuses.map((s) => [GROUP_STATUS.map[s], base.filter((g) => g.status === s).length, moneyCompact(base.filter((g) => g.status === s).reduce((n, g) => n + groupValue(g), 0))]) }}>
                <BarList label="Groups by status" format={count} onPick={(s) => f.set({ status: s })} rows={statuses.map((s) => ({ id: s, label: GROUP_STATUS.map[s], value: base.filter((g) => g.status === s).length }))} />
                <div className="mt-5 border-t border-line pt-4">
                  <BarList label="Function space use" format={count} top={use.available} rows={[{ id: 'space', label: 'Function space hours taken', value: use.used, note: `of ${count(use.available)}, ${use.rate === null ? 'N/A' : percent(use.rate, { digits: 0 })}` }]} />
                </div>
              </ChartCard>
              <DeadlineChart w={w} tasks={soon} />
            </div>
          </>
        )
      }}
    </SalesPage>
  )
}

function GroupForm({ w, act, dealId, onDone }: { w: SalesWorkspace; act: SalesAct; dealId: string; onDone: (id: string) => void }) {
  const deal = w.opportunities.find((o) => o.id === dealId)
  return (
    <CommandForm
      act={act}
      command="createGroup"
      submit="Save enquiry"
      done="Group opened"
      onDone={(r) => onDone(r.id)}
      fields={[
        { name: 'accountId', label: 'Account', type: 'select', options: accountOptions(w), value: deal?.accountId },
        ...groupFields(w, deal && { name: deal.name, type: deal.type === 'wedding' ? 'wedding' : deal.type === 'mice' ? 'meeting' : 'group', villaId: deal.villaId, start: `${deal.from}T09:00`, end: `${deal.to}T17:00`, pax: deal.pax, rooms: deal.rooms, budget: deal.value }),
      ]}
      input={(v) => ({ accountId: v.text('accountId'), opportunityId: deal?.id ?? null, ...readGroup(v) })}
    />
  )
}
