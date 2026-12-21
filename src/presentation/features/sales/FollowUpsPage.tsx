import { Plus } from 'lucide-react'
import { ACTIVITY_TYPE, PRIORITY, type Activity } from '@/domain/sales/model'
import { isOverdue, isUnreported } from '@/domain/sales/rules'
import { addDays, daysBetween, fullDay } from '@/lib/dates'
import { plural } from '@/lib/format'
import { Input } from '../../ui/Field'
import { Tag } from '../../ui/Badge'
import { StatTile } from '../../ui/StatTile'
import { EmptyState } from '../../ui/States'
import { DialogButton, RowButtons } from './actions'
import { CommandForm, SalesPage, SalesTable } from './kit'
import { activityFields, readActivity } from './recordFields'
import { ActivityActions } from './records'
import { AgingChart } from './salesCharts'
import { followUpItems, options, ownerOptions, useFilters, villaOptions } from './useSales'

const TABS = { overdue: 'Overdue', today: 'Today', upcoming: 'Upcoming', unreported: 'Not reported' } as const
type Tab = keyof typeof TABS

/** S10: what each salesperson still owes a client, oldest first. */
export default function FollowUpsPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const open = (a: Activity) => a.followUp !== null && !a.followUp.doneAt
        const tests: Record<Tab, (a: Activity) => boolean> = {
          overdue: (a) => isOverdue(a, w.today),
          today: (a) => open(a) && a.followUp!.due === w.today,
          upcoming: (a) => open(a) && a.followUp!.due > w.today,
          unreported: (a) => isUnreported(a, w.today),
        }
        const text = f.get('q').toLowerCase()
        const day = (a: Activity) => a.followUp?.due ?? a.at.slice(0, 10)
        const base = w.activities.filter((a) => (!text || `${w.accountName(a.accountId)} ${a.followUp?.action ?? ''} ${a.code}`.toLowerCase().includes(text)) && (!f.get('priority') || a.priority === f.get('priority')) && (!f.get('from') || day(a) >= f.get('from')) && (!f.get('to') || day(a) <= f.get('to')) && (!f.get('owner') || a.ownerId === f.get('owner')) && (!f.get('villa') || w.accounts.find((x) => x.id === a.accountId)?.villaId === f.get('villa')))
        const keys = Object.keys(TABS) as Tab[]
        const tab = keys.find((k) => k === f.get('tab')) ?? keys.find((k) => base.some(tests[k])) ?? 'today'
        const rows = base.filter(tests[tab])
        const late = (a: Activity) => Math.max(0, daysBetween(day(a), w.today))
        return (
          <div className="space-y-4">
            {w.may('planActivity') && (
              <div className="flex justify-end">
                <DialogButton title="Add a follow-up" hint="It goes on your calendar as a planned activity." label="Follow-up" size="md" variant="accent" icon={<Plus aria-hidden className="size-4" />}>
                  {(close) => <CommandForm act={act} command="planActivity" submit="Save follow-up" done="Follow-up planned" onDone={close} fields={activityFields(w)} input={(v) => readActivity(w, v)} />}
                </DialogButton>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {keys.map((k) => (
                <StatTile key={k} label={TABS[k]} value={base.filter(tests[k]).length} active={tab === k} onClick={() => f.set({ tab: k })} />
              ))}
            </div>
            <SalesTable
              label={TABS[tab]}
              f={f}
              today={w.today}
              rows={rows}
              total={base.length}
              rowKey={(a) => a.id}
              href={(a) => `/sales/activities/${a.id}`}
              defaultSort={{ key: 'due', dir: 'asc' }}
              search="Company, step or code"
              exportName="follow-ups"
              part="activities"
              actions={(a) => (
                <RowButtons>
                  {open(a) && w.may('completeFollowUp') && (
                    <>
                      <DialogButton title={a.followUp!.action} label="Complete">
                        {(close) => <CommandForm act={act} command="completeFollowUp" id={a.id} submit="Mark done" done="Follow-up done" onDone={close} fields={[{ name: 'note', label: 'What you did', wide: true }]} input={(v) => ({ id: a.id, note: v.text('note') })} />}
                      </DialogButton>
                      <DialogButton title="Move to another day" label="Reschedule">
                        {(close) => <CommandForm act={act} command="moveFollowUp" id={a.id} submit="Move it" done="Follow-up moved" onDone={close} fields={[{ name: 'due', label: 'New date', type: 'date', value: addDays(w.today, 1) }, { name: 'time', label: 'Time', type: 'time', value: a.followUp!.time }, { name: 'reason', label: 'Reason' }]} input={(v) => ({ id: a.id, due: v.text('due'), time: v.text('time'), reason: v.text('reason') })} />}
                      </DialogButton>
                    </>
                  )}
                  <ActivityActions act={act} row={a} />
                </RowButtons>
              )}
              extra={
                <>
                  <Input aria-label="Due from" type="date" value={f.get('from')} onChange={(e) => f.set({ from: e.target.value })} className="h-10" />
                  <Input aria-label="Due until" type="date" value={f.get('to')} onChange={(e) => f.set({ to: e.target.value })} className="h-10" />
                </>
              }
              selects={[
                { name: 'owner', label: 'Owner', options: ownerOptions(w, 'Everyone') },
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
                { name: 'priority', label: 'Priority', options: options(PRIORITY.map, 'Any priority') },
              ]}
              empty={<EmptyState title="Nothing here">Open another tile to see the rest.</EmptyState>}
              columns={[
                { key: 'step', header: 'Next step', value: (a) => a.followUp?.action, cell: (a) => a.followUp?.action ?? 'Record the result' },
                { key: 'account', header: 'Account', value: (a) => w.accountName(a.accountId), cell: (a) => w.accountName(a.accountId) },
                { key: 'due', header: 'Due', value: day, cell: (a) => <>{fullDay(day(a))}{a.followUp?.time && <span className="block text-xs text-muted">{a.followUp.time}</span>}</> },
                { key: 'priority', header: 'Priority', value: (a) => ['high', 'normal', 'low'].indexOf(a.priority), cell: (a) => <Tag tone={a.priority === 'high' ? 'accent' : 'neutral'}>{PRIORITY.map[a.priority]}</Tag> },
                { key: 'late', header: 'Days overdue', align: 'right', value: late, cell: (a) => (late(a) > 0 ? <Tag tone="accent">{plural(late(a), 'day')}</Tag> : 'On time') },
                { key: 'type', header: 'From', value: (a) => a.type, cell: (a) => `${ACTIVITY_TYPE.map[a.type]} ${a.code}`, hide: 'lg' },
                { key: 'owner', header: 'Owner', value: (a) => w.seatName(a.ownerId), cell: (a) => w.seatName(a.ownerId) },
                { key: 'status', header: 'Status', value: () => TABS[tab], cell: () => TABS[tab], hide: 'xl' },
              ]}
            />
            <AgingChart w={w} title="Follow-ups by age" items={followUpItems(base)} />
          </div>
        )
      }}
    </SalesPage>
  )
}
