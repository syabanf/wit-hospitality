import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { MEETING_LABEL, PRIORITY } from '@/domain/sales/model'
import { fullDay } from '@/lib/dates'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { PageBar } from '../../ui/PageBar'
import { StatTile } from '../../ui/StatTile'
import { CommandForm, Panel, SalesPage, SalesTable } from './kit'
import { personOptions, planFields, readPlan } from './recordFields'
import { PlanActions } from './records'
import { DeadlineTrend } from './salesCharts'
import { options, PLAN_STATE, PLAN_TONE, planState, useFilters, villaOptions } from './useSales'
import { useSubPage } from '../../hooks/useSubPage'

const STATES = ['open', 'late', 'done'] as const

/** S27: what a meeting decided, who does it and by when. */
export default function ActionPlansPage() {
  const f = useFilters()
  const { sub, back } = useSubPage('/sales/action-plans')
  return (
    <SalesPage>
      {(w, act) => {
        const base = w.actionPlans.filter((p) => (!f.get('meeting') || p.meeting === f.get('meeting')) && (!f.get('villa') || p.villaId === f.get('villa')) && (!f.get('pic') || p.picId === f.get('pic')) && (!f.get('q') || `${p.action} ${p.notes} ${p.reference}`.toLowerCase().includes(f.get('q').toLowerCase())))
        const status = f.get('status')
        const rows = base.filter((p) => !status || planState(p, w.today) === status)
        const count = (s: (typeof STATES)[number]) => base.filter((p) => planState(p, w.today) === s).length
        if (sub === 'new' && w.may('addActionPlan'))
          return (
            <>
              <PageBar fallback="/sales/action-plans" label="Action plans" />
              <Panel title="Notes and action">
                <p className="mb-4 text-sm text-muted">Write a monthly meeting down within three working days.</p>
                <CommandForm act={act} command="addActionPlan" submit="Add action" done="Action added" fields={planFields(w)} input={readPlan} onDone={back} />
              </Panel>
            </>
          )
        return (
          <div className="space-y-4">
            {w.may('addActionPlan') && (
              <div className="flex justify-end">
                <Link to="/sales/action-plans/new" className={buttonStyles({ variant: 'accent' })}><Plus aria-hidden className="size-4" /> Action plan</Link>
              </div>
            )}
            <div className="grid grid-cols-3 gap-3">
              {STATES.map((s) => <StatTile key={s} label={PLAN_STATE[s]} value={count(s)} active={status === s} onClick={() => f.set({ status: status === s ? '' : s })} />)}
            </div>
            <SalesTable
              label="Action plans"
              f={f}
              today={w.today}
              rows={rows}
              total={w.actionPlans.length}
              rowKey={(p) => p.id}
              href={(p) => `/sales/action-plans/${p.id}`}
              exportName="action-plans"
              search="Action, notes or reference"
              defaultSort={{ key: 'due', dir: 'asc' }}
              chips={[{ value: '', label: 'All', count: base.length }, ...STATES.map((s) => ({ value: s as string, label: PLAN_STATE[s], count: count(s) }))]}
              selects={[
                { name: 'meeting', label: 'Meeting', options: options(MEETING_LABEL, 'All meetings') },
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
                { name: 'pic', label: 'PIC', options: personOptions(w, 'Everyone') },
              ]}
              actions={(p) => <PlanActions act={act} row={p} />}
              columns={[
                { key: 'action', header: 'Action', value: (p) => p.action, cell: (p) => p.action },
                { key: 'meeting', header: 'Meeting', value: (p) => MEETING_LABEL[p.meeting], cell: (p) => MEETING_LABEL[p.meeting] },
                { key: 'villa', header: 'Property', value: (p) => (p.villaId ? w.villaName(p.villaId) : 'Whole company'), cell: (p) => (p.villaId ? w.villaName(p.villaId) : 'Whole company'), hide: 'lg' },
                { key: 'who', header: 'PIC', value: (p) => w.seatName(p.picId), cell: (p) => w.seatName(p.picId) },
                { key: 'due', header: 'Due', value: (p) => p.due, cell: (p) => fullDay(p.due) },
                { key: 'priority', header: 'Priority', value: (p) => p.priority, cell: (p) => <Tag tone={p.priority === 'high' ? 'accent' : 'neutral'}>{PRIORITY.map[p.priority]}</Tag>, hide: 'lg' },
                { key: 'status', header: 'Status', value: (p) => planState(p, w.today), cell: (p) => <Tag tone={PLAN_TONE[planState(p, w.today)]}>{PLAN_STATE[planState(p, w.today)]}</Tag> },
                { key: 'done', header: 'Completed', value: (p) => p.done?.on, cell: (p) => (p.done ? fullDay(p.done.on) : 'Not yet'), hide: 'xl' },
              ]}
            />
            <DeadlineTrend w={w} plans={base} />
          </div>
        )
      }}
    </SalesPage>
  )
}
