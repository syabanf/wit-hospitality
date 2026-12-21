import { AUDITORS } from '@/application/sales'
import { POSITION, type SalesLogEntry } from '@/domain/sales/model'
import { fullDay } from '@/lib/dates'
import { StatusPill, Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { DataTable } from '../../ui/DataTable'
import { Input } from '../../ui/Field'
import { FactGrid } from '../../ui/Headline'
import { EmptyState } from '../../ui/States'
import { when } from '../relations/shared'
import { Panel, SalesPage, SalesTable } from './kit'
import { options, useFilters, villaOptions } from './useSales'

const ACTION: Record<SalesLogEntry['action'], string> = { create: 'Create', update: 'Update', delete: 'Delete', approve: 'Approve', reject: 'Send back', status: 'Change status', export: 'Export' }
const kindOf = (entity: string) => entity.replace(/^sales-?/, '').replace(/^./, (c) => c.toUpperCase()) || 'Command'

/** S35: every change, approval and download in sales. Nobody edits or removes a line. */
export default function SalesAuditPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w) => {
        if (!AUDITORS.includes(w.me.position)) return <EmptyState title="For management">The General Manager, the Director of Sales & Marketing and the administrator read the audit trail.</EmptyState>
        const status = f.get('status')
        const day = (x: SalesLogEntry) => x.at.slice(0, 10)
        const base = w.log.filter((x) => (!f.get('who') || x.by === f.get('who')) && (!f.get('entity') || x.entity === f.get('entity')) && (!f.get('action') || x.action === f.get('action')) && (!f.get('villa') || x.villaId === f.get('villa')) && (!f.get('from') || day(x) >= f.get('from')) && (!f.get('to') || day(x) <= f.get('to')) && (!f.get('q') || `${x.summary} ${x.code} ${x.reason}`.toLowerCase().includes(f.get('q').toLowerCase())))
        const rows = base.filter((x) => !status || x.outcome === status)
        const picked = w.log.find((x) => x.id === f.get('open'))
        const each = (pick: (x: SalesLogEntry) => string) => [...new Set(w.log.map(pick))].sort()
        return (
          <div className="space-y-4">
            <p className="text-sm text-muted">Sales keeps its own trail, from the first command to the last download. Refused attempts stay in it too.</p>
            {picked && (
              <Panel title={picked.summary} action={<Button size="sm" variant="ghost" onClick={() => f.set({ open: '' })}>Close</Button>}>
                <FactGrid className="mb-4 grid-cols-2 lg:grid-cols-4" facts={[['Time', when(picked.at)], ['Who', `${picked.by}, ${POSITION.map[picked.position]}`], ['Record', `${kindOf(picked.entity)} ${picked.code}`], ['Reason', picked.reason || 'None given']]} />
                {picked.changes.length === 0 ? <p className="text-sm text-muted">No field changed with this line.</p> : (
                  <DataTable label="Before and after" rows={picked.changes} rowKey={(c) => c.field} columns={[{ key: 'field', header: 'Field', cell: (c) => c.field }, { key: 'before', header: 'Before', cell: (c) => <span className="break-all">{c.before || 'Empty'}</span> }, { key: 'after', header: 'After', cell: (c) => <span className="font-medium break-all">{c.after || 'Empty'}</span> }]} />
                )}
              </Panel>
            )}
            <SalesTable
              label="Sales audit trail"
              f={f}
              today={w.today}
              rows={rows}
              total={w.log.length}
              rowKey={(x) => x.id}
              href={(x) => `/sales/audit?open=${x.id}`}
              exportName="sales-audit"
              part="admin"
              search="Record, summary or reason"
              defaultSort={{ key: 'at', dir: 'desc' }}
              chips={[{ value: '', label: 'All', count: base.length }, { value: 'success', label: 'Success', count: base.filter((x) => x.outcome === 'success').length }, { value: 'refused', label: 'Refused', count: base.filter((x) => x.outcome === 'refused').length }]}
              selects={[
                { name: 'who', label: 'Person', options: [{ value: '', label: 'Everyone' }, ...each((x) => x.by).map((v) => ({ value: v, label: v }))] },
                { name: 'entity', label: 'Record type', options: [{ value: '', label: 'All records' }, ...each((x) => x.entity).map((v) => ({ value: v, label: kindOf(v) }))] },
                { name: 'action', label: 'Action', options: options(ACTION, 'All actions') },
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
              ]}
              extra={
                <>
                  <Input aria-label="From" type="date" value={f.get('from')} onChange={(e) => f.set({ from: e.target.value })} className="h-10" />
                  <Input aria-label="Until" type="date" value={f.get('to')} onChange={(e) => f.set({ to: e.target.value })} className="h-10" />
                </>
              }
              columns={[
                { key: 'summary', header: 'What', value: (x) => x.summary, cell: (x) => <span className="line-clamp-2 max-w-sm">{x.summary}</span> },
                { key: 'at', header: 'Time', value: (x) => x.at, cell: (x) => <span className="whitespace-nowrap">{fullDay(day(x))}, {x.at.slice(11, 16)}</span> },
                { key: 'who', header: 'Who', value: (x) => x.by, cell: (x) => <>{x.by}<span className="block text-xs text-muted">{POSITION.map[x.position]}</span></> },
                { key: 'action', header: 'Action', value: (x) => x.action, cell: (x) => <Tag tone="neutral">{ACTION[x.action]}</Tag> },
                { key: 'record', header: 'Record', value: (x) => x.code, cell: (x) => <>{kindOf(x.entity)} <span className="font-mono text-xs">{x.code}</span></> },
                { key: 'villa', header: 'Property', value: (x) => x.villaId && w.villaName(x.villaId), cell: (x) => (x.villaId ? w.villaName(x.villaId) : 'All'), hide: 'xl' },
                { key: 'reason', header: 'Reason', value: (x) => x.reason, cell: (x) => <span className="line-clamp-2">{x.reason || 'None'}</span>, hide: 'xl' },
                { key: 'outcome', header: 'Outcome', value: (x) => x.outcome, cell: (x) => <StatusPill tone={x.outcome === 'success' ? 'success' : 'accent'}>{x.outcome === 'success' ? 'Success' : 'Refused'}</StatusPill> },
              ]}
            />
          </div>
        )
      }}
    </SalesPage>
  )
}
