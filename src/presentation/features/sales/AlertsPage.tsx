import { Link } from 'react-router'
import { alertsOf, type SalesAlert } from '@/domain/sales/rules'
import { daysBetween, shortDay } from '@/lib/dates'
import { plural } from '@/lib/format'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { StatTile } from '../../ui/StatTile'
import { Tabs } from '../../ui/Tabs'
import { SalesPage, SalesTable } from './kit'
import { personOptions } from './recordFields'
import { AgingChart } from './salesCharts'
import { ALERT_TONE, alertPath, alertState, options, SEVERITY, SEVERITY_TONE, useFilters, villaOptions } from './useSales'

const KEYS = Object.keys(SEVERITY) as SalesAlert['severity'][]
const VIEWS = { mine: 'My alerts', all: 'All alerts', done: 'Resolved' } as const
type View = keyof typeof VIEWS

/** S29: every alert the records raise, who answers it and how long it waits. */
export default function AlertsPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w) => {
        const all = alertsOf(w, w.today)
        const team = w.me.position !== 'sales_executive'
        const view = (Object.keys(VIEWS) as View[]).find((v) => v === f.get('view') && (team || v !== 'all')) ?? (team ? 'all' : 'mine')
        const mine = (a: SalesAlert) => a.seatId === w.me.id
        const base = all.filter((a) => (view === 'all' || (view === 'done' ? team || mine(a) : mine(a))) && (!f.get('type') || a.type === f.get('type')) && (!f.get('villa') || a.villaId === f.get('villa')) && (!f.get('owner') || a.seatId === f.get('owner')))
        const open = base.filter((a) => !a.resolved)
        const status = f.get('status')
        const severity = f.get('severity')
        const late = (a: SalesAlert) => a.due < w.today
        const rows = (view === 'done' ? base.filter((a) => a.resolved) : open).filter((a) => (!severity || a.severity === severity) && (!status || (status === 'late' ? late(a) : status === 'escalated' ? a.escalated : a.acknowledged)))
        return (
          <div className="space-y-4">
            <Tabs label="Alerts" value={view} onChange={(v) => f.set({ view: v, status: '' })} options={(options(VIEWS) as { value: View; label: string }[]).filter((o) => team || o.value !== 'all')} />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label="High" value={open.filter((a) => a.severity === 'high').length} hint="Act now" active={severity === 'high'} onClick={() => f.set({ severity: severity === 'high' ? '' : 'high' })} />
              <StatTile label="Warning" value={open.filter((a) => a.severity === 'warning').length} hint="Assigned" active={severity === 'warning'} onClick={() => f.set({ severity: severity === 'warning' ? '' : 'warning' })} />
              <StatTile label="Overdue" value={open.filter(late).length} hint="Goes to the manager after three days" active={status === 'late'} onClick={() => f.set({ status: status === 'late' ? '' : 'late' })} />
              <StatTile label="Resolved" value={base.length - open.length} active={view === 'done'} onClick={() => f.set({ view: view === 'done' ? '' : 'done', status: '' })} />
            </div>
            <SalesTable
              label="Alerts"
              f={f}
              today={w.today}
              rows={rows}
              total={all.length}
              rowKey={(a) => a.key}
              href={(a) => alertPath(a.key)}
              exportName="alerts"
              chips={view === 'done' ? undefined : [{ value: '', label: 'Open', count: open.length }, { value: 'seen', label: 'Seen', count: open.filter((a) => a.acknowledged).length }, { value: 'late', label: 'Overdue', count: open.filter(late).length }, { value: 'escalated', label: 'Escalated', count: open.filter((a) => a.escalated).length }]}
              selects={[
                { name: 'severity', label: 'Severity', options: options(SEVERITY, 'Any severity') },
                { name: 'type', label: 'Type', options: [{ value: '', label: 'All types' }, ...[...new Set(all.map((a) => a.type))].map((t) => ({ value: t, label: t }))] },
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
                ...(team ? [{ name: 'owner', label: 'PIC', options: personOptions(w, 'Everyone') }] : []),
              ]}
              actions={(a) => <Link to={alertPath(a.key)} className={buttonStyles({ variant: 'soft', size: 'sm' })}>{a.resolved ? 'View' : 'Act'}</Link>}
              columns={[
                { key: 'title', header: 'Alert', value: (a) => a.title, cell: (a) => <>{a.title}<span className="block text-xs font-normal text-muted">{a.type}</span></> },
                { key: 'severity', header: 'Severity', value: (a) => KEYS.indexOf(a.severity), cell: (a) => <Tag tone={SEVERITY_TONE[a.severity]}>{SEVERITY[a.severity]}</Tag> },
                { key: 'source', header: 'Source', value: (a) => a.source, cell: (a) => <span className="font-mono text-xs">{a.source}</span> },
                { key: 'villa', header: 'Property', value: (a) => a.villaId && w.villaName(a.villaId), cell: (a) => (a.villaId ? w.villaName(a.villaId) : 'All'), hide: 'xl' },
                { key: 'who', header: 'PIC', value: (a) => w.seatName(a.seatId), cell: (a) => (a.seatId ? w.seatName(a.seatId) : 'Marketing') },
                { key: 'since', header: 'Created', value: (a) => a.since, cell: (a) => shortDay(a.since), hide: 'xl' },
                { key: 'due', header: 'Due', value: (a) => a.due, cell: (a) => shortDay(a.due) },
                { key: 'age', header: 'Aging', align: 'right', value: (a) => daysBetween(a.since, w.today), cell: (a) => plural(daysBetween(a.since, w.today), 'day') },
                { key: 'state', header: 'Status', value: (a) => alertState(a, w.today), cell: (a) => <Tag tone={ALERT_TONE[alertState(a, w.today)]}>{alertState(a, w.today)}</Tag> },
                { key: 'escalated', header: 'Escalation', value: (a) => (a.escalated ? 1 : 0), cell: (a) => (a.escalated ? 'With the manager' : 'No'), hide: 'xl' },
              ]}
            />
            <AgingChart w={w} title="Alert aging by PIC" items={open.flatMap((a) => (a.seatId ? [{ ownerId: a.seatId, due: a.due }] : []))} />
          </div>
        )
      }}
    </SalesPage>
  )
}
