import { Link, useParams } from 'react-router'
import { CalendarPlus, Plus, Target } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { ACCOUNT_STATUS, ACTIVITY_TYPE, OUTCOME, SEGMENT, STAGE, TIERS, type SalesAccount, type Tier } from '@/domain/sales/model'
import { achievement, contractLabel, isNegative, productionOf, suggestedTier, weighted } from '@/domain/sales/rules'
import { addMonths, fullDay, shortDay, shortMonth } from '@/lib/dates'
import { count, money, moneyCompact, percent } from '@/lib/format'
import { LineChart } from '../../charts/LineChart'
import { seriesColor } from '../../charts/colors'
import { StatusPill, Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { FactGrid, Headline } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { Timeline } from '../relations/Timeline'
import { when } from '../relations/shared'
import { DialogButton } from './actions'
import { ChartCard } from './ChartCard'
import { contactFields, readContact } from './recordFields'
import { AccountActions, ActivityActions, ContactActions, ContractActions, DealActions } from './records'
import { CommandButton, CommandForm, Missing, Panel, SalesPage } from './kit'
import { ACCOUNT_TONE, accountOptions, CONTRACT_TONE, ownerOptions, STAGE_TONE, useFilters, type SalesAct } from './useSales'

const TABS = ['overview', 'contacts', 'activity', 'pipeline', 'contracts', 'production', 'credit', 'history'] as const
type Tab = (typeof TABS)[number]
const TAB_LABEL: Record<Tab, string> = { overview: 'Overview', contacts: 'Contacts', activity: 'Activity', pipeline: 'Pipeline', contracts: 'Contracts', production: 'Production', credit: 'Credit', history: 'Audit' }

/** S06: everything about one company, and its qualification. */
export default function AccountPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const a = w.accounts.find((x) => x.id === id)
        return a ? <Detail key={a.id} w={w} act={act} a={a} /> : <Missing what="account" />
      }}
    </SalesPage>
  )
}

interface Props {
  w: SalesWorkspace
  act: SalesAct
  a: SalesAccount
}

function Detail({ w, act, a }: Props) {
  const f = useFilters()
  const tab = TABS.find((t) => t === f.get('tab')) ?? 'overview'
  const year = productionOf(a.id, w.production, `${w.today.slice(0, 4)}-01`)
  const open = a.status === 'active' || a.status === 'dormant'
  const deals = w.contracts.filter((c) => c.accountId === a.id && c.status === 'active')
  const committed = deals.reduce((n, c) => n + c.commitment, 0)
  const made = deals.reduce((n, c) => n + achievement(c, w.production).actual, 0)
  return (
    <>
      <PageBar
        fallback="/sales/accounts"
        label="Accounts"
        actions={
          <>
            <AccountActions act={act} row={a} page />
            {w.may('planActivity') && a.status !== 'closed' && (
              <Link to={`/sales/activities?new=1&account=${a.id}`} className={buttonStyles({ variant: 'card' })}>
                <CalendarPlus aria-hidden className="size-4" /> Plan activity
              </Link>
            )}
            {w.may('createOpportunity') && open && (
              <Link to={`/sales/pipeline?new=1&account=${a.id}`} className={buttonStyles({ variant: 'accent' })}>
                <Target aria-hidden className="size-4" /> New deal
              </Link>
            )}
          </>
        }
      />
      <Card className="mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs text-muted">{a.code}</p>
            <Headline>{a.name}</Headline>
            <p className="mt-1 text-sm text-muted">
              {SEGMENT.map[a.segment]} · {a.city} · {w.villaName(a.villaId)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {a.tier && <Tag tone={a.tier === 'A' ? 'accent' : 'neutral'}>Tier {a.tier}</Tag>}
            <StatusPill tone={ACCOUNT_TONE[a.status]}>{ACCOUNT_STATUS.map[a.status]}</StatusPill>
          </div>
        </div>
        <FactGrid
          className="mt-4 grid-cols-2 lg:grid-cols-3"
          facts={[
            ['Owner', w.seatName(a.ownerId)],
            ['Nights this year', count(year.roomNights)],
            ['Revenue this year', moneyCompact(year.revenue)],
            ['Open pipeline', moneyCompact(w.opportunities.filter((o) => o.accountId === a.id).reduce((s, o) => s + (o.closedOn ? 0 : weighted(o, w.settings)), 0))],
            ['Commitment', committed ? `${count(committed)} nights` : 'No active contract'],
            ['Achievement', committed ? `${percent(made / committed, { digits: 0 })}, ${count(made)} nights` : 'N/A'],
          ]}
        />
        {a.mergedInto && (
          <p className="mt-3 text-sm">
            Merged into{' '}
            <Link to={`/sales/accounts/${a.mergedInto}`} className="text-accent-text hover:underline">
              {w.accountName(a.mergedInto)}
            </Link>
          </p>
        )}
      </Card>
      <div className="no-scrollbar mb-4 overflow-x-auto">
        <Tabs label="Account" value={tab} onChange={(t) => f.set({ tab: t === 'overview' ? '' : t })} options={TABS.map((t) => ({ value: t, label: TAB_LABEL[t] }))} />
      </div>
      <TabBody tab={tab} w={w} act={act} a={a} />
    </>
  )
}

function TabBody({ tab, w, act, a }: Props & { tab: Tab }) {
  if (tab === 'overview') return <Overview w={w} act={act} a={a} />
  if (tab === 'credit') return <Credit w={w} act={act} a={a} />
  if (tab === 'production') return <ProductionTab w={w} a={a} />
  if (tab === 'history')
    return (
      <Panel title="Audit trail">
        <Timeline entries={a.history} />
      </Panel>
    )
  if (tab === 'contacts')
    return (
      <Panel
        title="Contacts"
        action={
          w.may('addContact') && (
            <DialogButton title="Add a contact" label="Add contact" variant="accent" icon={<Plus aria-hidden className="size-4" />}>
              {(close) => <CommandForm act={act} command="addContact" submit="Add contact" done="Contact added" onDone={close} fields={contactFields()} input={(v) => ({ id: a.id, ...readContact(v) })} />}
            </DialogButton>
          )
        }
      >
        <DataTable
          label="Contacts"
          rows={a.contacts}
          rowKey={(c) => c.id}
          columns={[
            { key: 'name', header: 'Name', cell: (c) => <span className="font-medium">{c.name}</span> },
            { key: 'position', header: 'Position', cell: (c) => c.position },
            { key: 'email', header: 'Email', cell: (c) => (c.email ? <a className="text-accent-text hover:underline" href={`mailto:${c.email}`}>{c.email}</a> : 'None') },
            { key: 'phone', header: 'Phone', cell: (c) => (c.phone ? <a className="whitespace-nowrap text-accent-text hover:underline" href={`tel:${c.phone}`}>{c.phone}</a> : 'None') },
            { key: 'birthday', header: 'Birthday', cell: (c) => (c.birthday ? shortDay(c.birthday) : 'None') },
            { key: 'actions', header: '', align: 'right', cell: (c) => <ContactActions act={act} row={c} accountId={a.id} /> },
          ]}
        />
      </Panel>
    )
  if (tab === 'activity') {
    const rows = w.activities.filter((x) => x.accountId === a.id).sort((x, y) => y.at.localeCompare(x.at))
    return (
      <Panel title="Activity">
        {rows.length === 0 ? <EmptyState title="Nothing planned yet">Plan a call or a visit from the button above.</EmptyState> : (
          <DataTable
            label="Activity"
            rows={rows}
            rowKey={(x) => x.id}
            columns={[
              { key: 'at', header: 'When', cell: (x) => <Link className="font-medium whitespace-nowrap hover:underline" to={`/sales/activities/${x.id}`}>{when(x.at)}</Link> },
              { key: 'type', header: 'Type', cell: (x) => ACTIVITY_TYPE.map[x.type] },
              { key: 'outcome', header: 'Outcome', cell: (x) => (x.outcome ? OUTCOME.map[x.outcome] : 'Planned') },
              { key: 'next', header: 'Next step', cell: (x) => (x.followUp ? `${x.followUp.action}, ${shortDay(x.followUp.due)}` : 'None') },
              { key: 'owner', header: 'PIC', cell: (x) => w.seatName(x.ownerId) },
              { key: 'actions', header: '', align: 'right', cell: (x) => <ActivityActions act={act} row={x} /> },
            ]}
          />
        )}
      </Panel>
    )
  }
  if (tab === 'pipeline') {
    const rows = w.opportunities.filter((o) => o.accountId === a.id)
    return (
      <Panel title="Deals">
        {rows.length === 0 ? <EmptyState title="No deal yet" /> : (
          <DataTable
            label="Deals"
            rows={rows}
            rowKey={(o) => o.id}
            columns={[
              { key: 'name', header: 'Deal', cell: (o) => <Link className="font-medium hover:underline" to={`/sales/pipeline/${o.id}`}>{o.name}</Link> },
              { key: 'stage', header: 'Stage', cell: (o) => <StatusPill tone={STAGE_TONE[o.stage]}>{STAGE.map[o.stage]}</StatusPill> },
              { key: 'value', header: 'Value', align: 'right', cell: (o) => moneyCompact(o.value) },
              { key: 'probability', header: 'Chance', align: 'right', cell: (o) => `${w.settings.probability[o.stage]}%` },
              { key: 'actions', header: '', align: 'right', cell: (o) => <DealActions act={act} row={o} /> },
            ]}
          />
        )}
      </Panel>
    )
  }
  const contracts = w.contracts.filter((c) => c.accountId === a.id)
  return (
    <Panel title="Contracts">
      {contracts.length === 0 ? <EmptyState title="No contract yet" /> : (
        <DataTable
          label="Contracts"
          rows={contracts}
          rowKey={(c) => c.id}
          columns={[
            { key: 'code', header: 'Contract', cell: (c) => <Link className="font-medium hover:underline" to={`/sales/contracts/${c.id}`}>{c.code} v{c.version}</Link> },
            { key: 'dates', header: 'Valid', cell: (c) => `${fullDay(c.from)} to ${fullDay(c.to)}` },
            { key: 'commitment', header: 'Commitment', align: 'right', cell: (c) => count(c.commitment) },
            { key: 'done', header: 'Achieved', align: 'right', cell: (c) => { const p = achievement(c, w.production).pct; return p === null ? 'N/A' : percent(p, { digits: 0 }) } },
            { key: 'status', header: 'Status', cell: (c) => { const s = contractLabel(c, w.today); return <StatusPill tone={CONTRACT_TONE[s] ?? 'neutral'}>{s}</StatusPill> } },
            { key: 'actions', header: '', align: 'right', cell: (c) => <ContractActions act={act} row={c} /> },
          ]}
        />
      )}
    </Panel>
  )
}

function Overview({ w, act, a }: Props) {
  const review = w.reviews.find((r) => r.accountId === a.id && isNegative(r))
  const suggested = suggestedTier(a.potentialNights, a.routineMice, w.settings)
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Panel title="Profile">
        <FactGrid
          className="grid-cols-1 sm:grid-cols-2"
          facts={[
            ['NPWP', a.npwp || 'Not on file'],
            ['Source', a.source],
            ['First enquiry', a.enquiry || 'None'],
            ['On file since', fullDay(a.createdOn)],
            ['Potential a year', `${count(a.potentialNights)} nights`],
            ['MICE needs', a.miceNeeds || 'None'],
            ['Runs events regularly', a.routineMice ? 'Yes' : 'No'],
            ['Main contact', a.contacts[0] ? `${a.contacts[0].name}, ${a.contacts[0].position}` : 'None'],
          ]}
        />
        {review && (
          <p className="mt-3 rounded-panel bg-warning-soft p-3 text-sm">
            A guest of this company scored {review.score}: “{review.text}”
          </p>
        )}
      </Panel>
      {(a.status === 'new' || a.status === 'active') && w.may('qualifyAccount') && (
        <Panel title={a.status === 'new' ? 'Qualify this lead' : 'Qualification'}>
          <CommandForm
            act={act}
            command="qualifyAccount"
            submit={a.status === 'new' ? 'Save qualification' : 'Update'}
            done="Qualification saved"
            fields={[
              { name: 'potentialNights', label: 'Room nights a year', type: 'number', value: a.potentialNights },
              { name: 'tier', label: 'Tier', type: 'select', options: TIERS.map((t) => ({ value: t, label: `Tier ${t}` })), value: a.tier ?? suggested, hint: `A from ${w.settings.tierA} nights or routine MICE, B from ${w.settings.tierB}` },
              { name: 'miceNeeds', label: 'MICE needs', type: 'textarea', value: a.miceNeeds },
              { name: 'routineMice', label: 'Runs events regularly', type: 'switch', value: a.routineMice },
              { name: 'result', label: 'Result', type: 'select', options: [{ value: 'active', label: 'Active' }, { value: 'closed', label: 'Closed' }] },
              { name: 'creditDays', label: 'Credit days asked for', type: 'number', value: a.credit?.days ?? 0, hint: 'Zero when they pay before departure. Finance decides.' },
              { name: 'creditReason', label: 'Why they need credit', type: 'textarea', value: a.credit?.reason },
            ]}
            input={(v) => ({ id: a.id, potentialNights: v.num('potentialNights'), tier: v.pick<Tier>('tier'), miceNeeds: v.text('miceNeeds'), routineMice: v.on('routineMice'), result: v.pick<'active' | 'closed'>('result'), creditDays: v.num('creditDays') || 0, creditReason: v.text('creditReason') })}
          />
        </Panel>
      )}
      {a.status !== 'closed' && w.may('assignOwner') && (
        <Panel title={a.ownerId ? 'Hand over' : 'Assign an owner'}>
          <CommandForm
            act={act}
            command="assignOwner"
            submit={a.ownerId ? 'Hand over' : 'Assign'}
            done="Owner saved"
            fields={[
              { name: 'ownerId', label: 'Owner', type: 'select', options: ownerOptions(w, 'Pick a salesperson'), value: a.ownerId },
              { name: 'reason', label: 'Reason', hint: a.ownerId ? undefined : 'Only needed when the owner changes.' },
            ]}
            input={(v) => ({ id: a.id, ownerId: v.text('ownerId'), reason: v.text('reason') })}
          />
        </Panel>
      )}
      <StandingPanel w={w} act={act} a={a} />
      <RecentActivity w={w} a={a} />
      {a.status === 'dormant' && (
        <Panel title="Win them back">
          <Link to="/sales/accounts/dormant" className="text-sm font-medium text-accent-text hover:underline">
            Open the reactivation queue
          </Link>
        </Panel>
      )}
    </div>
  )
}

/** Closes or reopens the account, and asks a manager to merge a twin. */
function StandingPanel({ w, act, a }: Props) {
  const closed = a.status === 'closed'
  const asked = w.mergeRequests.filter((m) => m.accountId === a.id || m.otherId === a.id)
  if (a.mergedInto || !w.may('requestMerge')) return null
  return (
    <Panel title="Standing">
      <p className="mb-4 text-sm text-muted">{closed ? 'This account is closed.' : 'An account with history closes; it never gets deleted.'}{asked.length > 0 && ' A merge request waits for a manager.'}</p>
      <div className="flex flex-wrap gap-2">
        {closed && w.may('reopenAccount') && (
          <DialogButton title={`Open ${a.name} again`} label="Open again">
            {(close) => <CommandForm act={act} command="reopenAccount" submit="Open again" done="Account opened" onDone={close} fields={[{ name: 'reason', label: 'Reason', wide: true }]} input={(v) => ({ id: a.id, reason: v.text('reason') })} />}
          </DialogButton>
        )}
        {!closed && w.may('closeAccount') && (
          <DialogButton title={`Close ${a.name}`} hint="Win or lose its open deals first." label="Close account">
            {(close) => <CommandForm act={act} command="closeAccount" submit="Close account" done="Account closed" onDone={close} fields={[{ name: 'reason', label: 'Reason', wide: true }]} input={(v) => ({ id: a.id, reason: v.text('reason') })} />}
          </DialogButton>
        )}
        {!closed && (
          <DialogButton title="Ask for a merge" hint="A Sales Manager compares the two and picks the one to keep." label="Request a merge">
            {(close) => <CommandForm act={act} command="requestMerge" submit="Send request" done="Merge request sent" onDone={close} fields={[{ name: 'otherId', label: 'Same company as', type: 'select', options: accountOptions(w).filter((o) => o.value !== a.id) }, { name: 'reason', label: 'Reason' }]} input={(v) => ({ accountId: a.id, otherId: v.text('otherId'), reason: v.text('reason') })} />}
          </DialogButton>
        )}
      </div>
    </Panel>
  )
}

function RecentActivity({ w, a }: Pick<Props, 'w' | 'a'>) {
  const rows = w.activities.filter((x) => x.accountId === a.id).sort((x, y) => y.at.localeCompare(x.at)).slice(0, 4)
  return (
    <Panel title="Recent activity">
      {rows.length === 0 ? <p className="text-sm text-muted">Nothing planned yet.</p> : (
        <ul className="divide-y divide-line text-sm">
          {rows.map((x) => (
            <li key={x.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
              <Link to={`/sales/activities/${x.id}`} className="font-medium hover:underline">{shortDay(x.at.slice(0, 10))}, {ACTIVITY_TYPE.map[x.type].toLowerCase()}</Link>
              <span>{x.outcome ? OUTCOME.map[x.outcome] : 'Planned'}</span>
              <span className="w-full text-xs text-muted">{x.followUp ? `Next: ${x.followUp.action}` : 'No next step'} · {w.seatName(x.ownerId)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function Credit({ w, act, a }: Props) {
  const c = a.credit
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Panel title="Credit terms">
        {c ? (
          <FactGrid
            className="grid-cols-2"
            facts={[
              ['Asked for', `${c.days} days`],
              ['Decision', c.status === 'pending' ? 'Waiting for Finance' : c.status === 'approved' ? `Approved, ${c.approvedDays} days` : 'Refused'],
              ['Reason', c.reason],
              ['Decided by', c.decidedBy ?? 'Nobody yet'],
            ]}
          />
        ) : (
          <p className="text-sm text-muted">This company pays before or at departure.</p>
        )}
        {c?.status === 'pending' && w.may('decideCredit') && (
          <div className="mt-4 space-y-3">
            <CommandForm act={act} command="decideCredit" submit="Approve credit" done="Credit approved" fields={[{ name: 'days', label: 'Days to approve', type: 'number', value: c.days }]} input={(v) => ({ id: a.id, approve: true, days: v.num('days') })} />
            <CommandButton act={act} command="decideCredit" id="-no" input={{ id: a.id, approve: false, days: 0 }} done="Credit refused">
              Refuse
            </CommandButton>
          </div>
        )}
      </Panel>
      {c?.status !== 'pending' && a.status !== 'closed' && w.may('requestCredit') && (
        <Panel title="Ask Finance for credit">
          <CommandForm act={act} command="requestCredit" submit="Send to Finance" done="Request sent" fields={[{ name: 'days', label: 'Days', type: 'number', value: c?.approvedDays ?? 30 }, { name: 'reason', label: 'Reason', type: 'textarea' }]} input={(v) => ({ id: a.id, days: v.num('days'), reason: v.text('reason') })} />
        </Panel>
      )}
    </div>
  )
}

function ProductionTab({ w, a }: Pick<Props, 'w' | 'a'>) {
  const months = Array.from({ length: 12 }, (_, i) => addMonths(`${w.today.slice(0, 7)}-01`, i - 11).slice(0, 7))
  const rows = w.production.filter((p) => p.accountId === a.id).sort((x, y) => y.month.localeCompare(x.month))
  const nights = months.map((m) => productionOf(a.id, w.production, m, m).roomNights)
  const revenue = months.map((m) => productionOf(a.id, w.production, m, m).revenue)
  if (rows.length === 0) return <EmptyState title="No production yet">Room nights show here once a group closes or a stay is linked to the company.</EmptyState>
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {([['Room nights', nights, count], ['Revenue', revenue, moneyCompact]] as const).map(([title, values, format], i) => (
          <ChartCard key={title} w={w} feed="pms_read" title={`${title}, last 12 months`} note={`${title === 'Revenue' ? 'IDR' : 'Room nights'} by stay month, every property`} data={{ head: ['Month', title], rows: months.map((m, n) => [`${shortMonth(`${m}-01`)} ${m.slice(0, 4)}`, format(values[n]!)]) }}>
            <LineChart label={`${title} a month`} labels={months.map((m) => shortMonth(`${m}-01`))} series={[{ id: 'v', label: title, values, color: seriesColor(i + 1), area: true }]} format={format} tick={format} />
          </ChartCard>
        ))}
      </div>
      <Panel title="By month and property">
        <DataTable
          label="Production"
          rows={rows}
          rowKey={(p) => `${p.month}-${p.villaId}-${p.revenue}`}
          columns={[
            { key: 'month', header: 'Month', cell: (p) => `${shortMonth(`${p.month}-01`)} ${p.month.slice(0, 4)}` },
            { key: 'villa', header: 'Property', cell: (p) => w.villaName(p.villaId) },
            { key: 'nights', header: 'Room nights', align: 'right', cell: (p) => count(p.roomNights) },
            { key: 'revenue', header: 'Revenue', align: 'right', cell: (p) => money(p.revenue) },
          ]}
        />
      </Panel>
    </div>
  )
}
