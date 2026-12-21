import { useParams } from 'react-router'
import { AUDITORS } from '@/application/sales'
import { POSITION } from '@/domain/sales/model'
import { StatusPill } from '../../ui/Badge'
import { DataTable } from '../../ui/DataTable'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { when } from '../relations/shared'
import { Panel, SalesPage } from './kit'
import { AUDIT_ACTION, kindOf } from './useSales'

/** S35, one line of the trail: who did what, and every field before and after. */
export default function SalesAuditEntryPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w) => {
        const x = AUDITORS.includes(w.me.position) && w.log.find((e) => e.id === id)
        if (!x) return <><PageBar fallback="/sales/audit" label="Sales audit trail" /><Missing what="audit line" /></>
        return (
          <RecordPage
            fallback="/sales/audit"
            label="Sales audit trail"
            title={x.summary}
            tag={<StatusPill tone={x.outcome === 'success' ? 'success' : 'accent'}>{x.outcome === 'success' ? 'Success' : 'Refused'}</StatusPill>}
            facts={[
              ['Time', when(x.at)],
              ['Who', `${x.by}, ${POSITION.map[x.position]}`],
              ['Action', AUDIT_ACTION[x.action]],
              ['Record', `${kindOf(x.entity)} ${x.code}`],
              ['Property', x.villaId ? w.villaName(x.villaId) : 'All'],
              ['Reason', x.reason || 'None given'],
            ]}
          >
            <Panel title="Before and after">
              {x.changes.length === 0 ? <p className="text-sm text-muted">No field changed with this line.</p> : (
                <DataTable label="Before and after" rows={x.changes} rowKey={(c) => c.field} columns={[{ key: 'field', header: 'Field', cell: (c) => c.field }, { key: 'before', header: 'Before', cell: (c) => <span className="break-all">{c.before || 'Empty'}</span> }, { key: 'after', header: 'After', cell: (c) => <span className="font-medium break-all">{c.after || 'Empty'}</span> }]} />
              )}
            </Panel>
          </RecordPage>
        )
      }}
    </SalesPage>
  )
}
