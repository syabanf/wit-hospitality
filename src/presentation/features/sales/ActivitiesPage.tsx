import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { ACTIVITY_TYPE, OUTCOME, type Activity } from '@/domain/sales/model'
import { isUnreported, weekOf } from '@/domain/sales/rules'
import { addDays, shortDay, startOfWeek, weekdayDay } from '@/lib/dates'
import { cn } from '@/lib/cn'
import { Tag, type Tone } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { PageBar } from '../../ui/PageBar'
import { ViewToggle } from '../../ui/ViewToggle'
import { when } from '../relations/shared'
import { CommandButton, CommandForm, Meter, Panel, SalesPage, SalesTable } from './kit'
import { activityFields, activityTypeOptions, readActivity } from './recordFields'
import { ActivityActions } from './records'
import { CallsChart, ConversionChart } from './salesCharts'
import { ownerOptions, useFilters, villaOptions, type SalesAct } from './useSales'
import { useSubPage } from '../../hooks/useSubPage'

const PLAN = { submitted: 'Waiting for review', approved: 'Approved', returned: 'Sent back' } as const
const state = (a: Activity, today: string): { key: 'done' | 'unreported' | 'planned'; label: string; tone: Tone } => (a.doneAt ? { key: 'done', label: OUTCOME.map[a.outcome!], tone: 'success' } : isUnreported(a, today) ? { key: 'unreported', label: 'No result', tone: 'accent' } : { key: 'planned', label: 'Planned', tone: 'neutral' })

/** S08: the week's calls and visits per salesperson, the target counter and the Monday review. */
export default function ActivitiesPage() {
  const f = useFilters()
  const navigate = useNavigate()
  const { sub } = useSubPage('/sales/activities')
  return (
    <SalesPage>
      {(w, act) => {
        const week = startOfWeek(/^\d{4}-\d{2}-\d{2}$/.test(f.get('week')) ? f.get('week') : w.today)
        const owner = f.get('owner')
        const rows = w.activities.filter((a) => weekOf(a.at) === week && (!owner || a.ownerId === owner) && (!f.get('type') || a.type === f.get('type')) && (!f.get('villa') || w.accounts.find((x) => x.id === a.accountId)?.villaId === f.get('villa')) && (!f.get('state') || state(a, w.today).key === f.get('state')))
        const people = new Set(owner ? [owner] : ownerOptions(w).map((o) => o.value).filter((id) => w.seats.find((s) => s.id === id)?.position === 'sales_executive'))
        const calls = rows.filter((a) => a.type === 'call' && a.doneAt).length
        const target = w.settings.weeklyCalls * Math.max(1, w.me.position === 'sales_executive' ? 1 : people.size)
        const list = f.get('view') === 'list'
        if (sub === 'new' && w.may('planActivity')) return <><PageBar fallback="/sales/activities" label="Activities" /><PlanForm w={w} act={act} account={f.get('account')} onDone={(at) => navigate(`/sales/activities?week=${weekOf(at)}`, { replace: true })} /></>
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button size="icon" variant="card" aria-label="Previous week" onClick={() => f.set({ week: addDays(week, -7) })}>
                <ChevronLeft aria-hidden className="size-4" />
              </Button>
              <p className="min-w-36 text-center font-medium">
                {shortDay(week)} to {shortDay(addDays(week, 6))}
              </p>
              <Button size="icon" variant="card" aria-label="Next week" onClick={() => f.set({ week: addDays(week, 7) })}>
                <ChevronRight aria-hidden className="size-4" />
              </Button>
              {w.me.position !== 'sales_executive' && <Select compact tone="card" aria-label="Salesperson" value={owner} options={ownerOptions(w, 'Everyone')} onChange={(e) => f.set({ owner: e.target.value })} />}
              <Select compact tone="card" aria-label="Type" value={f.get('type')} options={activityTypeOptions(w, 'All types')} onChange={(e) => f.set({ type: e.target.value })} />
              <Select compact tone="card" aria-label="Property" value={f.get('villa')} options={villaOptions(w, 'All properties')} onChange={(e) => f.set({ villa: e.target.value })} />
              <Select compact tone="card" aria-label="Status" value={f.get('state')} options={[{ value: '', label: 'Any status' }, { value: 'planned', label: 'Planned' }, { value: 'done', label: 'Result recorded' }, { value: 'unreported', label: 'No result' }]} onChange={(e) => f.set({ state: e.target.value })} />
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <ViewToggle value={list ? 'table' : 'cards'} cardsLabel="Week" onChange={(v) => f.set({ view: v === 'table' ? 'list' : '' })} />
                {w.may('planActivity') && (
                  <Link to="/sales/activities/new" className={buttonStyles({ variant: 'accent' })}>
                    <Plus aria-hidden className="size-4" /> Plan activity
                  </Link>
                )}
              </div>
            </div>
            <Card className="flex flex-wrap items-center justify-between gap-3 py-4">
              <p className="text-sm">
                <span className="text-lg font-semibold tabular">{calls}</span> of {target} calls made this week
              </p>
              <Meter value={calls / target} label="Calls against target" />
            </Card>
            {list ? <WeekList w={w} act={act} rows={rows} f={f} /> : <WeekGrid w={w} rows={rows} week={week} />}
            <Plans w={w} act={act} week={week} />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <CallsChart w={w} week={week} owner={owner} />
              <ConversionChart w={w} />
            </div>
          </div>
        )
      }}
    </SalesPage>
  )
}

function PlanForm({ w, act, account, onDone }: { w: SalesWorkspace; act: SalesAct; account: string; onDone: (at: string) => void }) {
  const [at, setAt] = useState(`${w.today}T10:00`)
  return (
    <Panel title="Plan an activity">
      <div onChange={(e) => { const t = e.target as HTMLInputElement; if (t.name === 'at') setAt(t.value) }}>
        <CommandForm
          act={act}
          command="planActivity"
          submit="Save plan"
          done="Activity planned"
          fields={activityFields(w, { accountId: account })}
          input={(v) => readActivity(w, v)}
          onDone={() => onDone(at)}
        />
      </div>
    </Panel>
  )
}

function WeekGrid({ w, rows, week }: { w: SalesWorkspace; rows: readonly Activity[]; week: string }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4 xl:grid-cols-7">
      {Array.from({ length: 7 }, (_, i) => addDays(week, i)).map((day) => {
        const items = rows.filter((a) => a.at.startsWith(day)).sort((a, b) => a.at.localeCompare(b.at))
        return (
          <section key={day} aria-label={weekdayDay(day)} className={cn('rounded-card border bg-card p-3 shadow-card', day === w.today ? 'border-accent' : 'border-line', items.length === 0 && 'hidden md:block')}>
            <h3 className={cn('mb-2 text-sm font-semibold', day === w.today && 'text-accent-text')}>{weekdayDay(day)}</h3>
            <ul className="space-y-2">
              {items.map((a) => {
                const s = state(a, w.today)
                return (
                  <li key={a.id}>
                    <Link to={`/sales/activities/${a.id}`} className="block rounded-panel bg-raised p-2.5 text-sm hover:bg-control">
                      <span className="text-xs text-muted tabular">
                        {a.at.slice(11, 16)} · {ACTIVITY_TYPE.map[a.type]}
                      </span>
                      <span className="block font-medium break-words">{w.accountName(a.accountId)}</span>
                      <Tag tone={s.tone} className="mt-1.5">{s.label}</Tag>
                      {w.me.position !== 'sales_executive' && <span className="mt-1 block text-xs text-muted">{w.seatName(a.ownerId)}</span>}
                    </Link>
                  </li>
                )
              })}
              {items.length === 0 && <li className="text-xs text-muted">Free</li>}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function WeekList({ w, act, rows, f }: { w: SalesWorkspace; act: SalesAct; rows: readonly Activity[]; f: ReturnType<typeof useFilters> }) {
  const q = f.get('q').toLowerCase()
  const villa = (a: Activity) => w.villaName(w.accounts.find((x) => x.id === a.accountId)?.villaId ?? '')
  const pic = (a: Activity) => w.accounts.find((x) => x.id === a.accountId)?.contacts.find((c) => c.id === a.contactId)?.name ?? 'None'
  const plan = (a: Activity) => {
    const p = w.weekPlans.find((x) => x.ownerId === a.ownerId && x.week === weekOf(a.at))
    return p ? PLAN[p.status] : 'Not submitted'
  }
  const shown = rows.filter((a) => !q || `${w.accountName(a.accountId)} ${a.objective}`.toLowerCase().includes(q))
  return (
    <SalesTable
      label="Activities"
      f={f}
      today={w.today}
      rows={shown}
      total={rows.length}
      search="Company or objective"
      rowKey={(a) => a.id}
      href={(a) => `/sales/activities/${a.id}`}
      defaultSort={{ key: 'at', dir: 'asc' }}
      exportName="activities"
              part="activities"
      actions={(a) => <ActivityActions act={act} row={a} />}
      columns={[
        { key: 'at', header: 'When', value: (a) => a.at, cell: (a) => when(a.at) },
        { key: 'type', header: 'Type', value: (a) => a.type, cell: (a) => ACTIVITY_TYPE.map[a.type] },
        { key: 'account', header: 'Account', value: (a) => w.accountName(a.accountId), cell: (a) => w.accountName(a.accountId) },
        { key: 'pic', header: 'PIC', value: (a) => pic(a), cell: pic, hide: 'lg' },
        { key: 'villa', header: 'Property', value: (a) => villa(a), cell: villa, hide: 'xl' },
        { key: 'plan', header: 'Plan status', value: (a) => plan(a), cell: plan, hide: 'xl' },
        { key: 'objective', header: 'Objective', value: (a) => a.objective, cell: (a) => a.objective || 'None', hide: 'xl' },
        { key: 'owner', header: 'Owner', value: (a) => w.seatName(a.ownerId), cell: (a) => w.seatName(a.ownerId), hide: 'lg' },
        { key: 'state', header: 'Result', value: (a) => state(a, w.today).label, cell: (a) => <Tag tone={state(a, w.today).tone}>{state(a, w.today).label}</Tag> },
        { key: 'due', header: 'Next step due', value: (a) => a.followUp?.due, cell: (a) => (a.followUp ? shortDay(a.followUp.due) : 'None') },
      ]}
    />
  )
}

function Plans({ w, act, week }: { w: SalesWorkspace; act: SalesAct; week: string }) {
  const mine = w.weekPlans.find((p) => p.ownerId === w.me.id && p.week === week)
  const team = w.weekPlans.filter((p) => p.week === week && p.ownerId !== w.me.id && w.seats.some((s) => s.id === p.ownerId))
  if (w.me.position === 'sales_executive')
    return (
      <Panel title="My weekly plan" action={mine?.status !== 'approved' && <CommandButton act={act} command="submitWeek" input={{ week }} variant="accent" done="Plan submitted">{mine ? 'Submit again' : 'Submit for review'}</CommandButton>}>
        <p className="text-sm text-muted">{mine ? `${PLAN[mine.status]}${mine.note ? `: ${mine.note}` : '.'}` : 'Submit it by Friday. Your manager reviews it on Monday.'}</p>
      </Panel>
    )
  if (team.length === 0) return null
  return (
    <Panel title="Weekly plans">
      <ul className="space-y-4">
        {team.map((p) => (
          <li key={p.ownerId} className="rounded-panel bg-raised p-4">
            <p className="font-medium">{w.seatName(p.ownerId)}</p>
            <p className="mb-3 text-sm text-muted">{PLAN[p.status]}{p.note && `: ${p.note}`}</p>
            {p.status === 'submitted' && (
              <CommandForm act={act} command="reviewWeek" id={p.ownerId} submit="Save review" done="Review saved" fields={[{ name: 'decision', label: 'Decision', type: 'select', options: [{ value: 'approve', label: 'Approve' }, { value: 'return', label: 'Send back' }] }, { name: 'note', label: 'Note' }]} input={(v) => ({ ownerId: p.ownerId, week, approve: v.text('decision') === 'approve', note: v.text('note') })} />
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}
