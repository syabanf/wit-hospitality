import { Link, useParams } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { campaignFigures } from '@/domain/sales/figures'
import { CAMPAIGN_STATUS, CHANNEL, SEGMENT, STAGE, type Campaign, type CampaignChannel } from '@/domain/sales/model'
import { fullDay, shortDay } from '@/lib/dates'
import { count, money, moneyCompact } from '@/lib/format'
import { StatusPill, Tag } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { Select } from '../../ui/Field'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { FactGrid, Headline } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { Timeline } from '../relations/Timeline'
import { DeleteButton } from './actions'
import { CommandButton, CommandForm, FoldCard, Missing, Panel, SalesPage } from './kit'
import { leadFields, readLead } from './leadForm'
import { CampaignActions } from './records'
import { FunnelChart, RoasChart, SpendChart } from './salesCharts'
import { CAMPAIGN_TONE, OBJECTIVE, options, roas, useFilters, type SalesAct } from './useSales'

const TABS = { overview: 'Overview', plan: 'Plan', approval: 'Approval', funnel: 'Funnel', leads: 'Leads', evaluation: 'Evaluation' } as const
type Tab = keyof typeof TABS
const DECISIONS = { continue: 'Continue', change: 'Change it', stop: 'Stop' } as const

/** S24: one campaign from plan and approval to results, leads and the lesson. */
export default function CampaignPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const c = w.campaigns.find((x) => x.id === id)
        return (
          <>
            <PageBar fallback="/sales/campaigns" label="Campaigns" actions={c && <CampaignActions act={act} row={c} page />} />
            {c ? <Detail w={w} act={act} c={c} /> : <Missing what="campaign" />}
          </>
        )
      }}
    </SalesPage>
  )
}

function Detail({ w, act, c }: { w: SalesWorkspace; act: SalesAct; c: Campaign }) {
  const f = useFilters()
  const tab = (Object.keys(TABS) as Tab[]).find((t) => t === f.get('tab')) ?? 'overview'
  const n = campaignFigures(c, w)
  const lead = c.objective === 'lead'
  const live = c.status === 'running' || c.status === 'ended'
  const leads = c.leadIds.map((id) => w.accounts.find((a) => a.id === id)).filter((a) => a !== undefined)
  const approvals = [
    { part: 'budget', label: 'Budget', by: c.budgetApprovedBy, who: 'dosm', wait: 'Director of Sales & Marketing' },
    { part: 'rate', label: 'Rate and promo code', by: c.rateApprovedBy, who: 'revenue', wait: 'Revenue Manager' },
  ] as const
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono text-xs text-muted">{c.code}</p>
              <Headline>{c.name}</Headline>
              <p className="mt-1 text-sm text-muted">{OBJECTIVE[c.objective]} · {SEGMENT.map[c.segment]} · {c.channels.map((x) => CHANNEL.map[x]).join(', ')} · {c.villaIds.map(w.villaName).join(', ')}</p>
            </div>
            <StatusPill tone={CAMPAIGN_TONE[c.status]}>{CAMPAIGN_STATUS.map[c.status]}</StatusPill>
          </div>
          <FactGrid
            className="mt-4 grid-cols-2 lg:grid-cols-4"
            facts={[
              ['Runs', `${fullDay(c.from)} to ${fullDay(c.to)}`],
              ['Spent', `${moneyCompact(n.spend)} of ${moneyCompact(c.budget)}`],
              lead ? ['Pipeline from leads', moneyCompact(n.pipeline)] : ['Booked', `${moneyCompact(n.revenue)} of ${moneyCompact(c.targetRevenue)}`],
              lead ? ['Leads', count(leads.length)] : ['ROAS', roas(n.roas)],
              ['Promo code', c.promoCode || 'None'],
            ]}
          />
          <div className="mt-4 flex gap-2">
            {c.status === 'scheduled' && c.from <= w.today && <CommandButton act={act} command="startCampaign" input={{ id: c.id }} variant="accent" done="Campaign started">Start</CommandButton>}
            {c.status === 'running' && <CommandButton act={act} command="endCampaign" input={{ id: c.id }} done="Campaign ended">End campaign</CommandButton>}
          </div>
        </Card>
        <div className="no-scrollbar overflow-x-auto">
          <Tabs label="Campaign" value={tab} onChange={(t) => f.set({ tab: t === 'overview' ? '' : t })} options={options(TABS) as { value: Tab; label: string }[]} />
        </div>
        {tab === 'overview' && (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <SpendChart w={w} campaigns={[c]} />
              {!lead && <RoasChart w={w} campaigns={[c]} />}
            </div>
            <Results act={act} c={c} />
            {live && w.may('recordResults') && (
              <FoldCard title="Record a week" hint="Copy the numbers from the ad platform. Saving the same week and channel again replaces it.">
                <CommandForm
                  act={act}
                  command="recordResults"
                  submit="Save week"
                  done="Results saved"
                  fields={[
                    { name: 'week', label: 'Any day of the week', type: 'date', value: w.today },
                    { name: 'channel', label: 'Channel', type: 'select', options: c.channels.map((x) => ({ value: x, label: CHANNEL.map[x] })) },
                    { name: 'spend', label: 'Spend', type: 'number' },
                    { name: 'clicks', label: 'Clicks', type: 'number' },
                    { name: 'sessions', label: 'Website visits', type: 'number' },
                    { name: 'starts', label: 'Bookings started', type: 'number', value: 0 },
                    { name: 'bookings', label: 'Bookings made', type: 'number', value: 0 },
                    { name: 'revenue', label: 'Revenue', type: 'number', value: 0 },
                  ]}
                  input={(v) => ({ id: c.id, week: v.text('week'), channel: v.pick<CampaignChannel>('channel'), spend: v.num('spend'), clicks: v.num('clicks'), sessions: v.num('sessions'), starts: v.num('starts'), bookings: v.num('bookings'), revenue: v.num('revenue') })}
                />
              </FoldCard>
            )}
          </>
        )}
        {tab === 'plan' && (
          <Panel title="Plan">
            <FactGrid
              className="grid-cols-1 sm:grid-cols-2"
              facts={[
                ['Properties', c.villaIds.map(w.villaName).join(', ')],
                ['Channels', c.channels.map((x) => CHANNEL.map[x]).join(', ')],
                ['Objective', OBJECTIVE[c.objective]],
                ['Segment', SEGMENT.map[c.segment]],
                ['Budget', money(c.budget)],
                ['Target revenue', c.targetRevenue ? money(c.targetRevenue) : 'None'],
                ['Start', fullDay(c.from)],
                ['End', fullDay(c.to)],
                ['Promo code', c.promoCode || 'None'],
              ]}
            />
            <p className="mt-4 text-sm text-muted">{c.status === 'planned' ? 'Edit it with the button above until it is approved.' : 'The plan stays as approved.'}</p>
          </Panel>
        )}
        {tab === 'approval' && (
          <>
            <Panel title="Approval">
              <ul className="space-y-4 text-sm">
                {approvals.map((a) => (
                  <li key={a.part}>
                    <p className="font-medium">{a.label}</p>
                    <p className="text-muted">{a.by ? `Approved by ${a.by}` : `Waits for the ${a.wait}`}</p>
                    {!a.by && c.status === 'planned' && (w.me.position === a.who || w.me.position === 'admin') && (
                      <div className="mt-2">
                        <CommandButton act={act} command="approveCampaign" id={a.part} input={{ id: c.id, part: a.part }} variant="accent" size="sm" done={`${a.label} approved`}>Approve</CommandButton>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          </>
        )}
        {tab === 'funnel' && (lead ? <EmptyState title="Leads, no bookings">A lead campaign counts leads and their pipeline. See the tab Leads.</EmptyState> : <FunnelChart w={w} campaigns={[c]} />)}
        {tab === 'leads' && (
          <>
            <Panel title="Leads">
              {leads.length === 0 ? <p className="text-sm text-muted">No lead yet.</p> : (
                <DataTable
                  label="Leads"
                  rows={leads}
                  rowKey={(a) => a.id}
                  columns={[
                    { key: 'name', header: 'Account', cell: (a) => <Link to={`/sales/accounts/${a.id}`} className="font-medium hover:underline">{a.name}</Link> },
                    { key: 'owner', header: 'Owner', cell: (a) => w.seatName(a.ownerId) },
                    { key: 'stage', header: 'Stage', cell: (a) => { const o = w.opportunities.find((x) => x.accountId === a.id); return o ? STAGE.map[o.stage] : 'No deal yet' } },
                    { key: 'value', header: 'Pipeline', align: 'right', cell: (a) => money(w.opportunities.filter((o) => o.accountId === a.id && o.stage !== 'lost').reduce((x, o) => x + o.value, 0)) },
                  ]}
                />
              )}
            </Panel>
            {live && w.may('handOffLead') && (
              <FoldCard title="Hand a lead to sales" hint="A company already on file is linked, never copied.">
                <CommandForm act={act} command="handOffLead" submit="Hand over" done="Lead handed over" fields={leadFields(w, { source: 'Campaign', villaId: c.villaId, segment: c.segment })} input={(v) => ({ id: c.id, ...readLead(v) })} />
              </FoldCard>
            )}
          </>
        )}
        {tab === 'evaluation' && (
          <>
            {!c.evaluation && c.status !== 'ended' && <EmptyState title="After the campaign">Evaluate it within seven days of {fullDay(c.to)}.</EmptyState>}
            {c.status === 'ended' && w.may('evaluateCampaign') && (
              <Panel title="Evaluate">
                <CommandForm act={act} command="evaluateCampaign" submit="Save evaluation" done="Campaign evaluated" fields={[{ name: 'decision', label: 'Next time', type: 'select', options: Object.entries(DECISIONS).map(([value, label]) => ({ value, label })) }, { name: 'note', label: 'What you learned', type: 'textarea' }]} input={(v) => ({ id: c.id, decision: v.pick<keyof typeof DECISIONS>('decision'), note: v.text('note') })} />
              </Panel>
            )}
            {c.evaluation && (
              <Panel title="Evaluation" action={<Tag tone={c.evaluation.decision === 'stop' ? 'accent' : 'success'}>{DECISIONS[c.evaluation.decision]}</Tag>}>
                <p className="text-sm">{c.evaluation.note}</p>
              </Panel>
            )}
          </>
        )}
      </div>
      <div className="space-y-4">
        <Panel title="History">
          <Timeline entries={c.history} />
        </Panel>
      </div>
    </div>
  )
}

/** One line per week and channel, as marketing keyed it in. */
function Results({ act, c }: { act: SalesAct; c: Campaign }) {
  const f = useFilters()
  const rows = [...c.results].filter((r) => !f.get('channel') || r.channel === f.get('channel')).sort((a, b) => b.week.localeCompare(a.week))
  return (
    <Panel title="Results by week" action={<Select compact aria-label="Channel" value={f.get('channel')} options={[{ value: '', label: 'All channels' }, ...c.channels.map((x) => ({ value: x, label: CHANNEL.map[x] }))]} onChange={(e) => f.set({ channel: e.target.value })} />}>
      {rows.length === 0 ? <p className="text-sm text-muted">No week recorded yet.</p> : (
        <DataTable
          label="Results by week"
          rows={rows}
          rowKey={(r) => r.week + r.channel}
          columns={[
            { key: 'week', header: 'Week of', cell: (r) => shortDay(r.week) },
            { key: 'channel', header: 'Channel', cell: (r) => CHANNEL.map[r.channel] },
            { key: 'spend', header: 'Spend', align: 'right', cell: (r) => moneyCompact(r.spend) },
            { key: 'clicks', header: 'Clicks', align: 'right', cell: (r) => count(r.clicks) },
            { key: 'sessions', header: 'Visits', align: 'right', cell: (r) => count(r.sessions) },
            { key: 'bookings', header: 'Bookings', align: 'right', cell: (r) => count(r.bookings) },
            { key: 'revenue', header: 'Revenue', align: 'right', cell: (r) => moneyCompact(r.revenue) },
            { key: 'roas', header: 'ROAS', align: 'right', cell: (r) => roas(c.objective === 'booking' && r.spend > 0 ? r.revenue / r.spend : null) },
            { key: 'x', header: '', align: 'right', cell: (r) => <DeleteButton act={act} name={`the week of ${shortDay(r.week)}`} command="deleteResult" input={{ id: c.id, week: r.week, channel: r.channel }} effect={`${CHANNEL.map[r.channel]} loses that week’s numbers.`} /> },
          ]}
        />
      )}
    </Panel>
  )
}
