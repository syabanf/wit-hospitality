import { Link } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { DECISION, POSITION } from '@/domain/sales/model'
import { approvalQueue, type ApprovalRequest } from '@/domain/sales/rules'
import { daysBetween, shortDay } from '@/lib/dates'
import { plural } from '@/lib/format'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { DataTable } from '../../ui/DataTable'
import { StatTile } from '../../ui/StatTile'
import { EmptyState } from '../../ui/States'
import { when } from '../relations/shared'
import { Panel, SalesPage, SalesTable } from './kit'
import { APPROVAL_KIND, options, useFilters, villaOptions } from './useSales'

/** S22: everything that waits for a signature, each on its own page. */
export default function ApprovalsPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w) => {
        const all = approvalQueue(w, w.today)
        const mine = (r: ApprovalRequest) => r.step === w.me.position || w.me.position === 'admin'
        const late = (r: ApprovalRequest) => r.due < w.today
        const status = f.get('status')
        const base = all.filter((r) => (!f.get('kind') || r.kind === f.get('kind')) && (!f.get('villa') || r.villaId === f.get('villa')) && (!f.get('step') || r.step === f.get('step')))
        const rows = base.filter((r) => !status || (status === 'mine' ? mine(r) : late(r)))
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatTile label="Waiting" value={base.length} active={!status} onClick={() => f.set({ status: '' })} />
              <StatTile label="For you" value={base.filter(mine).length} active={status === 'mine'} onClick={() => f.set({ status: status === 'mine' ? '' : 'mine' })} />
              <StatTile label="Past its due date" value={base.filter(late).length} hint="Three days to decide" active={status === 'late'} onClick={() => f.set({ status: status === 'late' ? '' : 'late' })} />
            </div>
            <SalesTable
              label="Approval requests"
              f={f}
              today={w.today}
              rows={rows}
              total={all.length}
              exportName="approvals"
              part="contracts"
              rowKey={(r) => r.id}
              href={(r) => `/sales/approvals/${r.id}`}
              empty={<EmptyState title="Nothing waits for approval" />}
              selects={[
                { name: 'kind', label: 'Request type', options: options(APPROVAL_KIND, 'All request types') },
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
                { name: 'step', label: 'Step', options: [{ value: '', label: 'Any step' }, ...(['dosm', 'gm', 'finance'] as const).map((p) => ({ value: p, label: POSITION.map[p] }))] },
              ]}
              actions={(r) => <Link to={`/sales/approvals/${r.id}`} className={buttonStyles({ variant: 'soft', size: 'sm' })}>Review</Link>}
              columns={[
                { key: 'code', header: 'Request', value: (r) => r.code, cell: (r) => <>{r.title}<span className="block font-mono text-xs font-normal text-muted">{r.code}</span></> },
                { key: 'kind', header: 'Type', value: (r) => APPROVAL_KIND[r.kind], cell: (r) => APPROVAL_KIND[r.kind] },
                { key: 'account', header: 'Account', value: (r) => w.accountName(r.accountId), cell: (r) => w.accountName(r.accountId) },
                { key: 'villa', header: 'Property', value: (r) => w.villaName(r.villaId), cell: (r) => w.villaName(r.villaId), hide: 'xl' },
                { key: 'by', header: 'Submitted by', value: (r) => w.seatName(r.seatId), cell: (r) => w.seatName(r.seatId), hide: 'lg' },
                { key: 'at', header: 'Submitted', value: (r) => r.at, cell: (r) => shortDay(r.at), hide: 'lg' },
                { key: 'due', header: 'Due', value: (r) => r.due, cell: (r) => shortDay(r.due) },
                { key: 'age', header: 'Waiting', align: 'right', value: (r) => daysBetween(r.at, w.today), cell: (r) => plural(daysBetween(r.at, w.today), 'day') },
                { key: 'step', header: 'Step', value: (r) => POSITION.map[r.step], cell: (r) => POSITION.map[r.step] },
                { key: 'state', header: 'Status', value: (r) => (late(r) ? 0 : 1), cell: (r) => <Tag tone={late(r) ? 'accent' : 'neutral'}>{late(r) ? 'Late' : 'Waiting'}</Tag> },
              ]}
            />
            <Decided w={w} />
          </div>
        )
      }}
    </SalesPage>
  )
}

function Decided({ w }: { w: SalesWorkspace }) {
  const rows = [
    ...w.contracts.flatMap((c) => c.approvals.map((a) => ({ id: c.id + a.at + a.step, code: `${c.code} v${c.version}`, kind: APPROVAL_KIND.contract, account: c.accountId, decision: a.decision === 'approved' ? 'Approved' : 'Sent back', reason: a.reason, by: a.by, at: a.at }))),
    ...w.opportunities.flatMap((o) => o.history.filter((h) => /^Discount (approved|refused)/.test(h.label)).map((h) => ({ id: o.id + h.at, code: o.code, kind: APPROVAL_KIND.discount, account: o.accountId, decision: h.label.endsWith('approved') ? 'Approved' : 'Refused', reason: h.note, by: h.by, at: h.at }))),
    ...w.groups.flatMap((g) => g.displacements.filter((d) => d.decision).map((d) => ({ id: `${g.id}-${d.version}`, code: g.code, kind: APPROVAL_KIND.displacement, account: g.accountId, decision: DECISION.map[d.decision!], reason: d.reason, by: d.decidedBy ?? '', at: d.at }))),
  ].sort((a, b) => b.at.localeCompare(a.at))
  return (
    <Panel title="Decided earlier">
      {rows.length === 0 ? <p className="text-sm text-muted">No decision yet.</p> : (
        <DataTable
          label="Decided earlier"
          rows={rows.slice(0, 20)}
          rowKey={(r) => r.id}
          columns={[
            { key: 'code', header: 'Request', cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
            { key: 'kind', header: 'Type', cell: (r) => r.kind },
            { key: 'account', header: 'Account', cell: (r) => w.accountName(r.account) },
            { key: 'decision', header: 'Decision', cell: (r) => <Tag tone={r.decision === 'Approved' || r.decision === 'Accept' ? 'success' : 'warning'}>{r.decision}</Tag> },
            { key: 'reason', header: 'Reason', cell: (r) => r.reason || 'None' },
            { key: 'by', header: 'By', cell: (r) => r.by },
            { key: 'at', header: 'Time', cell: (r) => when(r.at) },
          ]}
        />
      )}
    </Panel>
  )
}
