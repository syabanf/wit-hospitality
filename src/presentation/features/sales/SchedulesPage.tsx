import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { nextRun } from '@/domain/sales/figures'
import { fullDay } from '@/lib/dates'
import { StatusPill, Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { PageBar } from '../../ui/PageBar'
import { when } from '../relations/shared'
import { CommandButton, CommandForm, Panel, SalesPage, SalesTable } from './kit'
import { FORMAT, FREQUENCY, readSchedule, scheduleFields } from './recordFields'
import { ScheduleActions } from './records'
import { RowButtons } from './actions'
import { useFilters, villaOptions } from './useSales'
import { useSubPage } from '../../hooks/useSubPage'

/** S28: who should get which report and when. The console sends no email, so every delivery is a simulation. */
export default function SchedulesPage() {
  const f = useFilters()
  const { sub, back } = useSubPage('/sales/schedules')
  return (
    <SalesPage>
      {(w, act) => {
        const base = w.schedules.filter((s) => (!f.get('villa') || s.villaId === f.get('villa')))
        const status = f.get('status')
        const rows = base.filter((s) => !status || s.active === (status === 'on'))
        if (sub === 'new' && w.may('saveSchedule'))
          return (
            <>
              <PageBar fallback="/sales/schedules" label="Report schedules" />
              <Panel title="New schedule">
                <CommandForm act={act} command="saveSchedule" submit="Save schedule" done="Schedule saved" fields={scheduleFields(w, undefined, f.get('report') || undefined)} input={readSchedule} onDone={back} />
              </Panel>
            </>
          )
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 rounded-card bg-warning-soft p-4 text-sm">No email leaves the console. A test run writes a line in the delivery log.</p>
              {w.may('saveSchedule') && <Link to="/sales/schedules/new" className={buttonStyles({ variant: 'accent' })}><Plus aria-hidden className="size-4" /> Schedule</Link>}
            </div>
            <SalesTable
              label="Report schedules"
              f={f}
              today={w.today}
              rows={rows}
              total={w.schedules.length}
              rowKey={(s) => s.id}
              href={(s) => `/sales/schedules/${s.id}`}
              chips={[{ value: '', label: 'All', count: base.length }, { value: 'on', label: 'On', count: base.filter((s) => s.active).length }, { value: 'off', label: 'Paused', count: base.filter((s) => !s.active).length }]}
              selects={[{ name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') }]}
              actions={(s) => (
                <RowButtons>
                  {w.may('toggleSchedule') && <CommandButton act={act} command="toggleSchedule" id={s.id} size="sm" variant="soft" input={{ id: s.id }} done={s.active ? 'Schedule paused' : 'Schedule resumed'}>{s.active ? 'Pause' : 'Resume'}</CommandButton>}
                  <ScheduleActions act={act} row={s} />
                </RowButtons>
              )}
              columns={[
                { key: 'report', header: 'Report', value: (s) => s.report, cell: (s) => <>{s.report}<span className="block font-mono text-xs font-normal text-muted">{s.id.toUpperCase()}</span></> },
                { key: 'scope', header: 'Scope', value: (s) => s.villaId, cell: (s) => (s.villaId ? w.villaName(s.villaId) : 'All properties') },
                { key: 'when', header: 'How often', value: (s) => s.frequency, cell: (s) => `${FREQUENCY[s.frequency]}, ${s.time}` },
                { key: 'next', header: 'Next run', value: (s) => (s.active ? nextRun(s.frequency, w.today) : ''), cell: (s) => (s.active ? fullDay(nextRun(s.frequency, w.today)) : 'Paused') },
                { key: 'to', header: 'To', value: (s) => s.recipients, cell: (s) => <span className="break-all">{s.recipients}</span>, hide: 'xl' },
                { key: 'format', header: 'Format', value: (s) => s.format, cell: (s) => FORMAT[s.format], hide: 'lg' },
                { key: 'last', header: 'Last delivery', value: (s) => s.runs[0]?.at, cell: (s) => (s.runs[0] ? <><Tag tone={s.runs[0].status === 'delivered' ? 'success' : 'accent'}>{s.runs[0].status === 'delivered' ? 'Delivered' : 'Failed'}</Tag><span className="block text-xs text-muted">{when(s.runs[0].at)}</span></> : 'None yet') },
                { key: 'status', header: 'Status', value: (s) => (s.active ? 1 : 0), cell: (s) => <StatusPill tone={s.active ? 'success' : 'neutral'}>{s.active ? 'On' : 'Paused'}</StatusPill> },
              ]}
            />
          </div>
        )
      }}
    </SalesPage>
  )
}
