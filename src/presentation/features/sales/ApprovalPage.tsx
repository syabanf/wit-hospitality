import { Link, useParams } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { CONTRACT_TYPE, DECISION, POSITION, RATE_SEASON, type Decision, type SalesContract } from '@/domain/sales/model'
import { approvalQueue, displacement, displacementIssues, latestDisplacement, type ApprovalKind } from '@/domain/sales/rules'
import { fullDay } from '@/lib/dates'
import { count, money, percent } from '@/lib/format'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { DataTable } from '../../ui/DataTable'
import { FactGrid } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { EmptyState } from '../../ui/States'
import { ContractDecision } from './ContractPage'
import { CommandForm, Panel, SalesPage } from './kit'
import { DiscountDecision } from './OpportunityPage'
import { APPROVAL_KIND, options, type SalesAct } from './useSales'

const HREF: Record<ApprovalKind, (id: string) => string> = { contract: (id) => `/sales/contracts/${id}`, discount: (id) => `/sales/pipeline/${id}?tab=approval`, displacement: (id) => `/sales/groups/${id}/displacement`, credit: (id) => `/sales/accounts/${id}` }

/** S22, one request: what is asked, beside what it replaces, and the decision. */
export default function ApprovalPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const r = approvalQueue(w, w.today).find((x) => x.id === id)
        if (!r) return <><PageBar fallback="/sales/approvals" label="Sales approvals" /><EmptyState title="Nothing left to decide">Someone decided this request, or it sits outside your scope. Sales approvals lists the decisions.</EmptyState></>
        const mine = r.step === w.me.position || w.me.position === 'admin'
        const late = r.due < w.today
        return (
          <RecordPage
            fallback="/sales/approvals"
            label="Sales approvals"
            title={r.title}
            tag={<Tag tone={late ? 'accent' : 'neutral'}>{late ? 'Late' : 'Waiting'}</Tag>}
            actions={<Link to={HREF[r.kind](r.recordId)} className={buttonStyles({ variant: 'card' })}>Open the record</Link>}
            facts={[
              ['Request', r.code],
              ['Type', APPROVAL_KIND[r.kind]],
              ['Account', w.accountName(r.accountId)],
              ['Property', w.villaName(r.villaId)],
              ['Submitted by', w.seatName(r.seatId)],
              ['Submitted', fullDay(r.at)],
              ['Due', fullDay(r.due)],
              ['Step', POSITION.map[r.step]],
            ]}
          >
            <Panel title="Review">
              {r.kind === 'contract' && <ContractReview w={w} act={act} c={w.contracts.find((c) => c.id === r.recordId)!} />}
              {r.kind === 'discount' && <DiscountReview w={w} act={act} id={r.recordId} mine={mine} />}
              {r.kind === 'displacement' && <DisplacementReview w={w} act={act} id={r.recordId} mine={mine} />}
              {r.kind === 'credit' && <CreditReview w={w} act={act} id={r.recordId} mine={mine} />}
            </Panel>
          </RecordPage>
        )
      }}
    </SalesPage>
  )
}

interface Props {
  w: SalesWorkspace
  act: SalesAct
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
