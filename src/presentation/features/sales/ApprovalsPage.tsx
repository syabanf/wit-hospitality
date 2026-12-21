import { Link } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { CONTRACT_TYPE, DECISION, POSITION, RATE_SEASON, type Decision, type SalesContract } from '@/domain/sales/model'
import { approvalQueue, displacement, displacementIssues, latestDisplacement, type ApprovalKind, type ApprovalRequest } from '@/domain/sales/rules'
import { daysBetween, fullDay, shortDay } from '@/lib/dates'
import { count, money, percent, plural } from '@/lib/format'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { DataTable } from '../../ui/DataTable'
import { FactGrid } from '../../ui/Headline'
import { StatTile } from '../../ui/StatTile'
import { EmptyState } from '../../ui/States'
import { when } from '../relations/shared'
import { ContractDecision } from './ContractPage'
import { CommandForm, Panel, SalesPage, SalesTable } from './kit'
import { DiscountDecision } from './OpportunityPage'
import { options, useFilters, villaOptions, type SalesAct } from './useSales'

const KIND: Record<ApprovalKind, string> = { contract: 'Contract', discount: 'Discount', displacement: 'Displacement', credit: 'Credit' }
const HREF: Record<ApprovalKind, (id: string) => string> = { contract: (id) => `/sales/contracts/${id}`, discount: (id) => `/sales/pipeline/${id}?tab=approval`, displacement: (id) => `/sales/groups/${id}/displacement`, credit: (id) => `/sales/accounts/${id}` }

/** S22: everything that waits for a signature, with the request beside the list. */
export default function ApprovalsPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const all = approvalQueue(w, w.today)
        const mine = (r: ApprovalRequest) => r.step === w.me.position || w.me.position === 'admin'
        const late = (r: ApprovalRequest) => r.due < w.today
        const status = f.get('status')
        const base = all.filter((r) => (!f.get('kind') || r.kind === f.get('kind')) && (!f.get('villa') || r.villaId === f.get('villa')) && (!f.get('step') || r.step === f.get('step')))
        const rows = base.filter((r) => !status || (status === 'mine' ? mine(r) : late(r)))
        const open = rows.find((r) => r.id === f.get('open')) ?? rows[0]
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
              href={(r) => HREF[r.kind](r.recordId)}
              empty={<EmptyState title="Nothing waits for approval" />}
              selects={[
                { name: 'kind', label: 'Request type', options: options(KIND, 'All request types') },
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
                { name: 'step', label: 'Step', options: [{ value: '', label: 'Any step' }, ...(['dosm', 'gm', 'finance'] as const).map((p) => ({ value: p, label: POSITION.map[p] }))] },
              ]}
              actions={(r) => <Button size="sm" variant={open?.id === r.id ? 'solid' : 'soft'} aria-pressed={open?.id === r.id} onClick={() => f.set({ open: r.id })}>Review</Button>}
              columns={[
                { key: 'code', header: 'Request', value: (r) => r.code, cell: (r) => <>{r.title}<span className="block font-mono text-xs font-normal text-muted">{r.code}</span></> },
                { key: 'kind', header: 'Type', value: (r) => KIND[r.kind], cell: (r) => KIND[r.kind] },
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
            {open && <Review key={open.id} w={w} act={act} r={open} />}
            <Decided w={w} />
          </div>
        )
      }}
    </SalesPage>
  )
}

interface Props {
  w: SalesWorkspace
  act: SalesAct
}

function Review({ w, act, r }: Props & { r: ApprovalRequest }) {
  const heading = (
    <FactGrid className="mb-5 grid-cols-2 lg:grid-cols-4" facts={[['Account', w.accountName(r.accountId)], ['Property', w.villaName(r.villaId)], ['Submitted by', w.seatName(r.seatId)], ['Due', fullDay(r.due)]]} />
  )
  const link = <Link to={HREF[r.kind](r.recordId)} className="text-sm font-medium text-accent-text hover:underline">Open the record</Link>
  const mine = r.step === w.me.position || w.me.position === 'admin'
  return (
    <Panel title={`Review ${r.code}`} action={link}>
      {heading}
      {r.kind === 'contract' && <ContractReview w={w} act={act} c={w.contracts.find((c) => c.id === r.recordId)!} />}
      {r.kind === 'discount' && <DiscountReview w={w} act={act} id={r.recordId} mine={mine} />}
      {r.kind === 'displacement' && <DisplacementReview w={w} act={act} id={r.recordId} mine={mine} />}
      {r.kind === 'credit' && <CreditReview w={w} act={act} id={r.recordId} mine={mine} />}
    </Panel>
  )
}

const Waits = ({ who }: { who: string }) => <p className="text-sm text-muted">{who} decides this one.</p>

function DiscountReview({ w, act, id, mine }: Props & { id: string; mine: boolean }) {
  const o = w.opportunities.find((x) => x.id === id)!
  return (
    <div className="space-y-4">
      <p className="text-sm">{o.discount!.pct}% on {money(o.value)}, above the {w.settings.discountLimitPct}% sales may give. {o.discount!.reason}.</p>
      {mine && w.may('decideDiscount') ? <DiscountDecision act={act} o={o} /> : <Waits who="The Director of Sales & Marketing" />}
    </div>
  )
}

function DisplacementReview({ w, act, id, mine }: Props & { id: string; mine: boolean }) {
  const g = w.groups.find((x) => x.id === id)!
  const d = latestDisplacement(g)!
  const r = displacement(d)
  const issues = displacementIssues(d, w.settings)
  return (
    <div className="space-y-4">
      <FactGrid className="grid-cols-2 lg:grid-cols-4" facts={[['Group revenue', money(r.group)], ['Guests it replaces', money(r.transient)], ['Net', money(r.net)], ['Rate to BAR', r.barPct === null ? 'N/A' : percent(r.barPct / 100, { digits: 0 })]]} />
      <p className="text-sm">{issues.join(' ') || 'Positive, and above the rate floor.'}</p>
      {mine && w.may('decideDisplacement') ? <CommandForm act={act} command="decideDisplacement" id={id} submit="Save decision" done="Decision saved" fields={[{ name: 'decision', label: 'Decision', type: 'select', options: options(DECISION.map) }, { name: 'reason', label: 'Reason', hint: issues.length ? 'Needed for an exception.' : undefined }]} input={(v) => ({ id, decision: v.pick<Decision>('decision'), reason: v.text('reason') })} /> : <Waits who="The Director of Sales & Marketing" />}
    </div>
  )
}

function CreditReview({ w, act, id, mine }: Props & { id: string; mine: boolean }) {
  const a = w.accounts.find((x) => x.id === id)!
  return (
    <div className="space-y-4">
      <p className="text-sm">{a.credit!.days} days asked. {a.credit!.reason}.</p>
      {mine && w.may('decideCredit') ? <CommandForm act={act} command="decideCredit" id={id} submit="Save decision" done="Credit decided" fields={[{ name: 'decision', label: 'Decision', type: 'select', options: [{ value: 'approve', label: 'Approve' }, { value: 'refuse', label: 'Refuse' }] }, { name: 'days', label: 'Days', type: 'number', value: a.credit!.days }]} input={(v) => ({ id, approve: v.text('decision') === 'approve', days: v.num('days') })} /> : <Waits who="Finance" />}
    </div>
  )
}

/** The contract as submitted, each line beside the version it replaces. */
function ContractReview({ w, act, c }: Props & { c: SalesContract }) {
  const before = w.contracts.find((x) => x.id === c.previousId)
  const facts: { label: string; now: string; old: string | null }[] = [
    { label: 'Type', now: CONTRACT_TYPE.map[c.type], old: before ? CONTRACT_TYPE.map[before.type] : null },
    { label: 'Valid', now: `${fullDay(c.from)} to ${fullDay(c.to)}`, old: before ? `${fullDay(before.from)} to ${fullDay(before.to)}` : null },
    { label: 'Commitment', now: `${count(c.commitment)} nights`, old: before ? `${count(before.commitment)} nights` : null },
    { label: 'Payment', now: c.payment, old: before?.payment ?? null },
    { label: 'Cancellation', now: c.cancellation, old: before?.cancellation ?? null },
    ...c.lines.map((l) => {
      const old = before?.lines.find((x) => x.roomType === l.roomType && x.season === l.season)
      return { label: `${l.roomType}, ${RATE_SEASON.map[l.season].toLowerCase()} season`, now: money(l.rate), old: old ? money(old.rate) : before ? 'New line' : null }
    }),
  ]
  return (
    <div className="space-y-4">
      <DataTable
        label="Contract terms"
        rows={facts}
        rowKey={(x) => x.label}
        columns={[
          { key: 'label', header: 'Term', cell: (x) => x.label },
          { key: 'now', header: `Version ${c.version}`, cell: (x) => <span className="font-medium">{x.now}</span> },
          { key: 'old', header: before ? `Version ${before.version}` : 'Earlier version', cell: (x) => x.old ?? 'None' },
          { key: 'changed', header: 'Change', cell: (x) => (x.old === null ? 'First version' : x.old === x.now ? 'Same' : <Tag tone="warning">Changed</Tag>) },
        ]}
      />
      <p className="text-sm"><span className="font-medium">Price justification.</span> {c.justification}</p>
      <ContractDecision act={act} c={c} />
    </div>
  )
}

function Decided({ w }: { w: SalesWorkspace }) {
  const rows = [
    ...w.contracts.flatMap((c) => c.approvals.map((a) => ({ id: c.id + a.at + a.step, code: `${c.code} v${c.version}`, kind: KIND.contract, account: c.accountId, decision: a.decision === 'approved' ? 'Approved' : 'Sent back', reason: a.reason, by: a.by, at: a.at }))),
    ...w.opportunities.flatMap((o) => o.history.filter((h) => /^Discount (approved|refused)/.test(h.label)).map((h) => ({ id: o.id + h.at, code: o.code, kind: KIND.discount, account: o.accountId, decision: h.label.endsWith('approved') ? 'Approved' : 'Refused', reason: h.note, by: h.by, at: h.at }))),
    ...w.groups.flatMap((g) => g.displacements.filter((d) => d.decision).map((d) => ({ id: `${g.id}-${d.version}`, code: g.code, kind: KIND.displacement, account: g.accountId, decision: DECISION.map[d.decision!], reason: d.reason, by: d.decidedBy ?? '', at: d.at }))),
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
