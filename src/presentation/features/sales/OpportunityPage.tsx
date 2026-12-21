import { Link, useNavigate, useParams } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { AVAILABILITY, DEAL_TYPE, DECISION, isGroupDeal, isRateDeal, STAGE, type Availability as AvailabilityStatus, type Opportunity } from '@/domain/sales/model'
import { quotesRates, quoteTotals } from '@/domain/sales/quotation'
import { daysInStage, isOpen, latestDisplacement, needsGroup, proposalBlocker, weighted } from '@/domain/sales/rules'
import { addDays, fullDay } from '@/lib/dates'
import { money, moneyCompact, plural } from '@/lib/format'
import { StatusPill, Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { StatTile } from '../../ui/StatTile'
import { Tabs } from '../../ui/Tabs'
import { FactGrid, Headline } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { Steps, type Step } from '../../ui/Steps'
import { AttachmentList } from '../shared/Attachments'
import { when } from '../relations/shared'
import { Timeline } from '../relations/Timeline'
import { Missing } from '../../ui/States'
import { CommandForm, FoldCard, Panel, SalesPage } from './kit'
import { masterOptions } from './recordFields'
import { DealActions } from './records'
import { options, STAGE_TONE, useFilters, type SalesAct } from './useSales'

const LADDER = ['prospect', 'proposal', 'negotiation', 'tentative', 'won'] as const

/** S12: one deal from first contact to won or lost; each stage opens the form that moves it on. */
export default function OpportunityPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const o = w.opportunities.find((x) => x.id === id)
        return (
          <>
            <PageBar fallback="/sales/pipeline" label="Pipeline" actions={o && <DealActions act={act} row={o} page />} />
            {o ? <Detail w={w} act={act} o={o} /> : <Missing what="deal" />}
          </>
        )
      }}
    </SalesPage>
  )
}

interface Props {
  w: SalesWorkspace
  act: SalesAct
  o: Opportunity
}

const TABS = { summary: 'Summary', availability: 'Availability', proposal: 'Proposal', negotiation: 'Negotiation', approval: 'Approval', history: 'History' } as const
type Tab = keyof typeof TABS

function Detail({ w, act, o }: Props) {
  const f = useFilters()
  const tab = (Object.keys(TABS) as Tab[]).find((t) => t === f.get('tab')) ?? 'summary'
  const at = LADDER.indexOf(o.stage as (typeof LADDER)[number])
  const steps: Step[] = LADDER.map((s, i) => ({ id: s, label: STAGE.map[s], hint: i === at && s !== 'won' ? `${plural(daysInStage(o, w.today), 'day')} here` : `${w.settings.probability[s]}% chance`, state: o.stage === 'lost' ? 'upcoming' : i < at || o.stage === 'won' ? 'done' : i === at ? 'current' : 'upcoming' }))
  const open = isOpen(o)
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs text-muted">{o.code}</p>
              <Headline>{o.name}</Headline>
              <p className="mt-1 text-sm text-muted">
                <Link to={`/sales/accounts/${o.accountId}`} className="text-accent-text hover:underline">
                  {w.accountName(o.accountId)}
                </Link>{' '}
                · {DEAL_TYPE.map[o.type]} · {w.villaName(o.villaId)}
              </p>
            </div>
            <StatusPill tone={STAGE_TONE[o.stage]}>{STAGE.map[o.stage]}</StatusPill>
          </div>
          {o.lost && <p className="mt-3 rounded-panel bg-raised p-3 text-sm">Lost: {o.lost.reason}{o.lost.note && `. ${o.lost.note}`}</p>}
          {o.stage === 'won' && <p className="mt-3 rounded-panel bg-success-soft p-3 text-sm">Won. {o.confirmation}{o.depositRef && `, deposit ${o.depositRef}`}</p>}
          {o.confirmationFile && <div className="mt-3"><AttachmentList files={[o.confirmationFile]} /></div>}
        </Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatTile label="Deal value" value={moneyCompact(o.value)} hint={money(o.value)} />
          <StatTile label="Probability" value={`${w.settings.probability[o.stage]}%`} hint="Set by the stage" />
          <StatTile label="Weighted value" value={moneyCompact(weighted(o, w.settings))} hint="Value times probability" />
        </div>
        <div className="no-scrollbar overflow-x-auto">
          <Tabs label="Deal" value={tab} onChange={(t) => f.set({ tab: t === 'summary' ? '' : t })} options={options(TABS) as { value: Tab; label: string }[]} />
        </div>
        {tab === 'summary' && <Summary w={w} act={act} o={o} />}
        {tab === 'availability' && <Availability w={w} act={act} o={o} />}
        {tab === 'proposal' && <Proposal w={w} act={act} o={o} />}
        {tab === 'negotiation' && <Negotiation w={w} act={act} o={o} />}
        {tab === 'approval' && <Approval w={w} act={act} o={o} />}
        {tab === 'history' && (
          <>
            <StageLog o={o} />
            <Panel title="Everything that happened">
              <Timeline entries={o.history} />
            </Panel>
          </>
        )}
      </div>
      <div className="space-y-4">
        <Panel title="Stage">
          <Steps label="Stages" steps={steps} />
        </Panel>
        {open && w.may('loseOpportunity') && (
          <FoldCard title="Mark as lost">
            <CommandForm act={act} command="loseOpportunity" variant="solid" submit="Mark lost" done="Deal closed as lost" fields={[{ name: 'reason', label: 'Reason', type: 'select', wide: true, options: [{ value: '', label: 'Pick the reason' }, ...masterOptions(w, 'lost_reason')] }, { name: 'note', label: 'Note', type: 'textarea', hint: 'Needed for Other.' }]} input={(v) => ({ id: o.id, reason: v.text('reason'), note: v.text('note') })} />
          </FoldCard>
        )}
      </div>
    </div>
  )
}

/** The deal's facts, and the step that moves it on now. */
function Summary({ w, act, o }: Props) {
  const navigate = useNavigate()
  const group = w.groups.find((g) => g.id === o.groupId)
  const contract = w.contracts.find((c) => c.id === o.contractId)
  const rate = isRateDeal(o.type)
  const next: Partial<Record<Opportunity['stage'], [Tab, string]>> = { prospect: ['proposal', 'Send the proposal'], proposal: ['negotiation', 'Record the terms'], negotiation: ['negotiation', rate ? 'Review the terms' : 'Set the option date'] }
  const step = next[o.stage]
  return (
    <>
      <Panel title="Opportunity summary">
        <FactGrid
          className="grid-cols-2 lg:grid-cols-3"
          facts={[
            ['Account', w.accountName(o.accountId)],
            ['Type', DEAL_TYPE.map[o.type]],
            ['Property', w.villaName(o.villaId)],
            ['First day', fullDay(o.from)],
            ['Last day', fullDay(o.to)],
            ['Rooms a night', o.rooms || 'None'],
            ['People', o.pax || 'None'],
            ['Expected close', fullDay(o.expectedClose)],
            ['Option date', o.optionDate ? fullDay(o.optionDate) : 'None'],
            ['Availability', o.availability ? AVAILABILITY.map[o.availability.status] : 'Not checked'],
            ['Owner', w.seatName(o.ownerId)],
            ['Group and contract', group ? <Link key="g" to={`/sales/groups/${group.id}`} className="text-accent-text hover:underline">{group.code}</Link> : contract ? <Link key="c" to={`/sales/contracts/${contract.id}`} className="text-accent-text hover:underline">{contract.code}</Link> : 'None'],
          ]}
        />
        {step && isOpen(o) && !needsGroup(o) && (
          <Link to={`?tab=${step[0]}`} className={buttonStyles({ variant: 'accent', className: 'mt-5' })}>
            {step[1]}
          </Link>
        )}
      </Panel>
      {needsGroup(o) && w.may('createGroup') && (
        <Panel title="Open the group record">
          <p className="mb-3 text-sm text-muted">Revenue calculates displacement on the group before you send an offer.</p>
          <Link to={`/sales/groups/new?deal=${o.id}`} className={buttonStyles({ variant: 'accent' })}>
            Open group
          </Link>
        </Panel>
      )}
      {(o.stage === 'tentative' || (o.stage === 'negotiation' && rate)) && w.may('winOpportunity') && (
        <Panel title="Close as won">
          <CommandForm
            act={act}
            command="winOpportunity"
            submit="Mark won"
            done="Deal won"
            fields={[{ name: 'confirmation', label: 'How the client confirmed', hint: 'Signed letter, email, purchase order.' }, ...(rate ? [] : [{ name: 'depositRef', label: 'Deposit reference' }]), { name: 'file', label: 'Confirmation file', type: 'file' }]}
            input={async (v) => ({ id: o.id, confirmation: v.text('confirmation'), depositRef: v.text('depositRef'), file: await act.upload(v.file('file')) })}
            onDone={() => {
              if (rate && !o.contractId && w.may('createContract')) navigate(`/sales/contracts/new?deal=${o.id}`)
              else if (isGroupDeal(o.type) && o.groupId) navigate(`/sales/groups/${o.groupId}`)
            }}
          />
        </Panel>
      )}
      {o.stage === 'won' && rate && !contract && w.may('createContract') && (
        <Panel title="Write the contract">
          <Link to={`/sales/contracts/new?deal=${o.id}`} className={buttonStyles({ variant: 'accent' })}>
            Draft contract
          </Link>
        </Panel>
      )}
    </>
  )
}

function Availability({ w, act, o }: Props) {
  const c = o.availability
  return (
    <>
      <Panel title="Last check" action={<Link to="/calendar" className="text-sm font-medium text-accent-text hover:underline">See the calendar</Link>}>
        {c ? <FactGrid className="grid-cols-2 lg:grid-cols-3" facts={[['Availability', AVAILABILITY.map[c.status]], ['Rooms free', c.free], ['Checked', when(c.at)], ['Alternatives', c.alternatives || 'None needed'], ['Note', c.note || 'None']]} /> : <p className="text-sm text-muted">Nobody checked these dates yet.</p>}
      </Panel>
      {isOpen(o) && w.may('recordAvailability') && (
        <Panel title={c ? 'Check again' : 'Record the check'}>
          <CommandForm act={act} command="recordAvailability" submit="Save the check" done="Availability saved" fields={[{ name: 'status', label: 'Availability', type: 'select', options: options(AVAILABILITY.map), value: c?.status }, { name: 'free', label: 'Rooms free on those dates', type: 'number', value: c?.free }, { name: 'alternatives', label: 'Alternatives', value: c?.alternatives, hint: 'Other dates, rooms or property, when it is not all free.' }, { name: 'note', label: 'Note', value: c?.note, hint: 'Where you checked: calendar or function diary.' }]} input={(v) => ({ id: o.id, status: v.pick<AvailabilityStatus>('status'), free: v.num('free'), alternatives: v.text('alternatives'), note: v.text('note') })} />
        </Panel>
      )}
    </>
  )
}

function Proposal({ w, act, o }: Props) {
  const blocked = proposalBlocker(o, w.groups)
  const early = o.stage === 'prospect' || o.stage === 'proposal' || o.stage === 'negotiation'
  const template = o.quote && w.templates.find((t) => t.id === o.quote!.templateId)
  const sums = o.quote && template && quoteTotals(o.quote, template)
  /** The value the lines give; a rate deal keeps the figure the seller enters. */
  const fromLines = sums && !quotesRates(o.type) ? sums.net : null
  return (
    <>
      <Panel title="Proposal versions" action={(early || o.quote) && <Link to={`/sales/pipeline/${o.id}/proposal`} className={buttonStyles({ variant: 'card', size: 'sm' })}>{o.quote ? 'Open quotation' : 'Write quotation'}</Link>}>
        {o.proposals.length === 0 ? (
          <p className="text-sm text-muted">Nothing sent yet.</p>
        ) : (
          <DataTable
            label="Proposal versions"
            rows={[...o.proposals].reverse()}
            rowKey={(p) => String(p.version)}
            columns={[
              { key: 'version', header: 'Version', cell: (p) => <span className="font-medium">Version {p.version}</span> },
              { key: 'at', header: 'Created and sent', cell: (p) => when(p.at) },
              { key: 'value', header: 'Value', align: 'right', cell: (p) => money(p.value) },
              { key: 'by', header: 'Author', cell: (p) => p.by },
              { key: 'file', header: 'File', cell: (p) => (p.document ? <Link to={`/sales/pipeline/${o.id}/proposal?version=${p.version}`} className="font-medium text-accent-text hover:underline">Quotation {p.document.number}</Link> : p.file ? <AttachmentList files={[p.file]} /> : 'None') },
            ]}
          />
        )}
      </Panel>
      {early && w.may('sendProposal') && (
        <Panel title={o.proposals.length ? 'Send a new version' : 'Send the proposal'}>
          {sums && <p className="mb-4 text-sm text-muted">{`The saved quotation goes along: ${money(sums.total)} for the client${fromLines === null ? '' : `, ${money(sums.net)} as the deal value before service and tax`}.`}</p>}
          {blocked ? (
            <p className="text-sm text-muted">{blocked}</p>
          ) : (
            <CommandForm act={act} command="sendProposal" submit="Record as sent" done="Proposal recorded" fields={[...(fromLines === null ? [{ name: 'value', label: 'Value of the offer', type: 'number' as const, value: o.value || '' }] : []), { name: 'file', label: 'Proposal PDF', type: 'file', hint: 'Send it from your own mail, then record it here.' }]} input={async (v) => ({ id: o.id, value: fromLines ?? v.num('value'), file: await act.upload(v.file('file')) })} />
          )}
        </Panel>
      )}
    </>
  )
}

function Negotiation({ w, act, o }: Props) {
  const open = o.stage === 'proposal' || o.stage === 'negotiation'
  return (
    <>
      <Panel title="Agreed terms">
        {o.terms ? (
          <FactGrid
            className="grid-cols-1 sm:grid-cols-2"
            facts={[
              ['Rate a night', money(o.terms.rate)],
              ['Includes', o.terms.inclusions || 'Room only'],
              ['Payment', o.terms.payment],
              ['Discount', o.discount ? `${o.discount.pct}%, ${o.discount.status === 'pending' ? 'waits for the DOSM' : o.discount.status}` : 'None'],
              ['Reason for the discount', o.discount?.reason || 'None'],
            ]}
          />
        ) : (
          <p className="text-sm text-muted">{o.stage === 'prospect' ? 'Send the proposal first.' : 'No terms recorded yet.'}</p>
        )}
      </Panel>
      {open && w.may('negotiate') && (
        <Panel title={o.terms ? 'Change the terms' : 'Record the terms'}>
          <CommandForm
            act={act}
            command="negotiate"
            submit="Save terms"
            done="Terms saved"
            fields={[
              { name: 'rate', label: 'Rate a night', type: 'number', value: o.terms?.rate },
              { name: 'discountPct', label: 'Discount %', type: 'number', value: o.discount?.pct ?? 0, hint: `Above ${w.settings.discountLimitPct}% goes to the DOSM.` },
              { name: 'inclusions', label: 'Includes', value: o.terms?.inclusions },
              { name: 'payment', label: 'Payment terms', value: o.terms?.payment },
              { name: 'discountReason', label: 'Reason for the discount', wide: true, value: o.discount?.reason },
            ]}
            input={(v) => ({ id: o.id, rate: v.num('rate'), inclusions: v.text('inclusions'), payment: v.text('payment'), discountPct: v.num('discountPct'), discountReason: v.text('discountReason') })}
          />
        </Panel>
      )}
      {o.stage === 'negotiation' && !isRateDeal(o.type) && w.may('holdOption') && (
        <Panel title="Hold with an option date">
          <CommandForm act={act} command="holdOption" submit="Hold" done="Deal held" fields={[{ name: 'optionDate', label: 'Client confirms by', type: 'date', value: addDays(w.today, 7), hint: 'The hold ends by itself after this day.' }]} input={(v) => ({ id: o.id, optionDate: v.text('optionDate') })} />
        </Panel>
      )}
    </>
  )
}

function Approval({ w, act, o }: Props) {
  const d = o.discount
  const group = w.groups.find((g) => g.id === o.groupId)
  const displacement = group && latestDisplacement(group)
  const asked = o.history.filter((h) => h.label.startsWith('Discount waits')).at(-1)
  const rows = [
    ...(d ? [{ id: 'discount', request: `${d.pct}% discount`, reason: d.reason, decision: d.status === 'pending' ? 'Waiting' : d.status === 'approved' ? 'Approved' : 'Refused', by: d.decidedBy ?? 'DOSM', due: asked ? fullDay(addDays(asked.at.slice(0, 10), 1)) : 'Next working day' }] : []),
    ...(displacement ? [{ id: 'displacement', request: `Displacement, version ${displacement.version}`, reason: displacement.reason, decision: displacement.decision ? DECISION.map[displacement.decision] : 'Waiting', by: displacement.decidedBy ?? 'DOSM', due: fullDay(addDays(displacement.at.slice(0, 10), 1)) }] : []),
  ]
  return (
    <>
      <Panel title="Approvals" action={group && <Link to={`/sales/groups/${group.id}/displacement`} className="text-sm font-medium text-accent-text hover:underline">Displacement</Link>}>
        {rows.length === 0 ? <p className="text-sm text-muted">Nothing on this deal needs approval. A discount above {w.settings.discountLimitPct}% does.</p> : (
          <DataTable
            label="Approvals"
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              { key: 'request', header: 'Request', cell: (r) => <span className="font-medium">{r.request}</span> },
              { key: 'reason', header: 'Reason', cell: (r) => r.reason || 'None' },
              { key: 'decision', header: 'Decision', cell: (r) => <Tag tone={r.decision === 'Waiting' ? 'warning' : r.decision === 'Approved' || r.decision === 'Accept' ? 'success' : 'neutral'}>{r.decision}</Tag> },
              { key: 'by', header: 'Approver', cell: (r) => r.by },
              { key: 'due', header: 'Due', cell: (r) => r.due },
            ]}
          />
        )}
      </Panel>
      {d?.status === 'pending' && w.may('decideDiscount') && (
        <Panel title={`Decide the ${d.pct}% discount`}>
          <DiscountDecision act={act} o={o} />
        </Panel>
      )}
    </>
  )
}

const STAGE_MOVE = new RegExp(`^(${STAGE.keys.map((s) => STAGE.map[s]).join('|')}) to (.+)$`)
function StageLog({ o }: { o: Opportunity }) {
  const rows = o.history.flatMap((h) => {
    const [, from, to] = STAGE_MOVE.exec(h.label) ?? []
    return from && to ? [{ ...h, from, to }] : []
  })
  return (
    <Panel title="Stage log">
      {rows.length === 0 ? <p className="text-sm text-muted">The deal is in its first stage.</p> : (
        <DataTable
          label="Stage log"
          rows={rows.reverse()}
          rowKey={(r) => r.at + r.to}
          columns={[
            { key: 'from', header: 'Previous', cell: (r) => r.from },
            { key: 'to', header: 'Next', cell: (r) => <span className="font-medium">{r.to}</span> },
            { key: 'by', header: 'Actor', cell: (r) => r.by },
            { key: 'at', header: 'Time', cell: (r) => when(r.at) },
            { key: 'note', header: 'Reason', cell: (r) => r.note || 'None' },
          ]}
        />
      )}
    </Panel>
  )
}

export function DiscountDecision({ act, o }: { act: SalesAct; o: Opportunity }) {
  return <CommandForm act={act} command="decideDiscount" id={o.id} submit="Save decision" done="Decision saved" fields={[{ name: 'decision', label: 'Decision', type: 'select', options: [{ value: 'approve', label: 'Approve' }, { value: 'refuse', label: 'Refuse' }] }, { name: 'reason', label: 'Reason', hint: 'Needed when you refuse.' }]} input={(v) => ({ id: o.id, approve: v.text('decision') === 'approve', reason: v.text('reason') })} />
}
