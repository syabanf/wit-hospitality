import { useParams } from 'react-router'
import { AUDIT_ACTION_LABEL, ROLE_LABEL, type AuditEntry } from '@/domain/access'
import { fullDay } from '@/lib/dates'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill } from '../../ui/Badge'
import { Card, CardHeader } from '../../ui/Card'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { AUDIT_TONE, timeOf } from './tones'

const fmt = (v: unknown) => (typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? ''))

function Diff({ entry }: { entry: AuditEntry }) {
  const keys = [...new Set([...Object.keys(entry.before ?? {}), ...Object.keys(entry.after ?? {})])]
  if (keys.length === 0) return <p className="text-sm text-muted">No field values were recorded for this change.</p>
  return (
    <dl className="grid grid-cols-[auto_1fr_1fr] gap-x-4 gap-y-2 text-sm">
      <dt className="font-semibold text-muted">Field</dt>
      <dt className="font-semibold text-muted">Before</dt>
      <dt className="font-semibold text-muted">After</dt>
      {keys.map((k) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words">{fmt(entry.before?.[k])}</dd>
          <dd className="min-w-0 font-medium break-words">{fmt(entry.after?.[k])}</dd>
        </div>
      ))}
    </dl>
  )
}

/** One line of the audit trail, with every field before and after. */
export default function AuditEntryPage() {
  const { id = '' } = useParams()
  const { access } = useServices()
  const resource = useResource('access.audit', () => access.audit())
  const bar = { fallback: '/access/audit', label: 'Audit trail' }
  return (
    <Gate resource={resource} what="audit trail" back={{ to: bar.fallback, label: 'Back to the audit trail' }}>
      {(d) => {
        const e = d.entries.find((x) => x.id === id)
        if (!e) return <><PageBar {...bar} /><Missing what="audit entry" /></>
        return (
          <RecordPage {...bar} title={e.summary} tag={<StatusPill tone={AUDIT_TONE[e.action]}>{AUDIT_ACTION_LABEL[e.action]}</StatusPill>} facts={[['When', `${fullDay(e.at.slice(0, 10))}, ${timeOf(e.at)}`], ['Who', `${e.userName}, ${ROLE_LABEL[e.role]}`], ['Record type', e.entity.replace(/-/g, ' ')], ['Record', <span key="id" className="font-mono text-sm break-all">{e.entityId}</span>]]}>
            <Card aria-labelledby="audit-values">
              <CardHeader id="audit-values" title="Before and after" />
              <Diff entry={e} />
            </Card>
          </RecordPage>
        )
      }}
    </Gate>
  )
}
