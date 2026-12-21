import { Link, useParams } from 'react-router'
import { nextRun } from '@/domain/sales/figures'
import { fullDay } from '@/lib/dates'
import { count } from '@/lib/format'
import { StatusPill, Tag } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { FactGrid, Headline } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { when } from '../relations/shared'
import { Missing } from '../../ui/States'
import { CommandButton, Panel, SalesPage } from './kit'
import { FORMAT, FREQUENCY } from './recordFields'
import { ScheduleActions } from './records'
import { SALES_REPORT, SCHEDULE_ROWS, type ReportSlug } from './useSales'

/** S28, one schedule: its settings, a test run and the delivery log. */
export default function SchedulePage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const s = w.schedules.find((x) => x.id === id)
        if (!s) return <><PageBar fallback="/sales/schedules" label="Report schedules" /><Missing what="schedule" /></>
        const slug = (Object.keys(SALES_REPORT) as ReportSlug[]).find((k) => SALES_REPORT[k] === s.report) ?? 'production'
        return (
          <>
            <PageBar fallback="/sales/schedules" label="Report schedules" actions={<ScheduleActions act={act} row={s} page />} />
            <div className="space-y-4">
              <Card>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <Headline>{s.report}</Headline>
                  <StatusPill tone={s.active ? 'success' : 'neutral'}>{s.active ? 'On' : 'Paused'}</StatusPill>
                </div>
                <FactGrid
                  className="grid-cols-2 lg:grid-cols-4"
                  facts={[
                    ['Scope', s.villaId ? w.villaName(s.villaId) : 'All properties'],
                    ['How often', `${FREQUENCY[s.frequency]}, ${s.time}`],
                    ['Next run', s.active ? fullDay(nextRun(s.frequency, w.today)) : 'Paused'],
                    ['Format', FORMAT[s.format]],
                    ['To', <span key="to" className="break-all">{s.recipients}</span>],
                    ['Report', <Link key="report" to={`/sales/reports?report=${slug}${s.villaId ? `&villa=${s.villaId}` : ''}`} className="text-accent-text hover:underline">Open it now</Link>],
                  ]}
                />
                <div className="mt-5 flex flex-wrap gap-2">
                  {w.may('runSchedule') && <CommandButton act={act} command="runSchedule" variant="accent" input={{ id: s.id, rows: SCHEDULE_ROWS[slug](w, s.villaId) }} done="Test run recorded">Test run (simulated)</CommandButton>}
                  {w.may('toggleSchedule') && <CommandButton act={act} command="toggleSchedule" input={{ id: s.id }} done={s.active ? 'Schedule paused' : 'Schedule resumed'}>{s.active ? 'Pause' : 'Resume'}</CommandButton>}
                </div>
              </Card>
              <Panel title="Delivery log">
                <p className="mb-3 text-sm text-muted">Simulated: no email leaves the console.</p>
                {s.runs.length === 0 ? <p className="text-sm">No delivery yet.</p> : (
                  <DataTable
                    label="Delivery log"
                    rows={s.runs}
                    rowKey={(r) => r.at + r.by}
                    columns={[
                      { key: 'at', header: 'Time', cell: (r) => when(r.at) },
                      { key: 'status', header: 'Result', cell: (r) => <Tag tone={r.status === 'delivered' ? 'success' : 'accent'}>{r.status === 'delivered' ? 'Delivered' : 'Failed'}</Tag> },
                      { key: 'rows', header: 'Rows', align: 'right', cell: (r) => count(r.rows) },
                      { key: 'by', header: 'Started by', cell: (r) => r.by },
                      { key: 'note', header: 'Note', cell: (r) => r.note },
                    ]}
                  />
                )}
              </Panel>
            </div>
          </>
        )
      }}
    </SalesPage>
  )
}
