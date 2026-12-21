import { Link, useNavigate, useParams } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { CONTRACT_STATUS, CONTRACT_TYPE, RATE_SEASON, type SalesContract } from '@/domain/sales/model'
import { achievement, APPROVAL_DAYS, contractLabel, renewalAdvice } from '@/domain/sales/rules'
import { addDays, fullDay } from '@/lib/dates'
import { count, money, percent } from '@/lib/format'
import { StatusPill, Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { FactGrid, Headline } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { Tabs } from '../../ui/Tabs'
import { Steps, type Step } from '../../ui/Steps'
import { AttachmentList } from '../shared/Attachments'
import { when } from '../relations/shared'
import { Timeline } from '../relations/Timeline'
import { Missing } from '../../ui/States'
import { CommandButton, CommandForm, Meter, Panel, SalesPage } from './kit'
import { ContractActions } from './records'
import { CONTRACT_TONE, options, useFilters, type SalesAct } from './useSales'

const LADDER = [
  ['draft', 'Draft'],
  ['waiting_dos', 'Director of Sales'],
  ['waiting_gm', 'General Manager'],
  ['sent', 'Client signs'],
  ['active', 'Active'],
] as const

const TABS = { terms: 'Terms', rates: 'Rate lines', justification: 'Justification', documents: 'Documents', versions: 'Versions', audit: 'Audit' } as const
type Tab = keyof typeof TABS

/** S21: one contract version, its rates, approvals, signature and what came in against the commitment. */
export default function ContractPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const c = w.contracts.find((x) => x.id === id)
        return c ? <Detail w={w} act={act} c={c} /> : <><PageBar fallback="/sales/contracts" label="Contracts" /><Missing what="contract" /></>
      }}
    </SalesPage>
  )
}

function Detail({ w, act, c }: { w: SalesWorkspace; act: SalesAct; c: SalesContract }) {
  const navigate = useNavigate()
  const done = achievement(c, w.production)
  const label = contractLabel(c, w.today)
  const at = LADDER.findIndex(([s]) => s === c.status)
  const past = at < 0
  const steps: Step[] = LADDER.map(([s, text], i) => ({ id: s, label: text, state: past || i < at || c.status === 'active' ? 'done' : i === at ? 'current' : 'upcoming' }))
  const versions = w.contracts.filter((x) => x.code === c.code).sort((a, b) => b.version - a.version)
  const f = useFilters()
  const tab = (Object.keys(TABS) as Tab[]).find((t) => t === f.get('tab')) ?? 'terms'
  const deal = w.opportunities.find((o) => o.id === c.opportunityId)
  const newest = versions[0]?.id === c.id
  async function revise(kind: 'addendum' | 'renewal') {
    const r = await act.run('reviseContract', { id: c.id, kind }, kind === 'renewal' ? 'Renewal drafted' : 'Addendum drafted', kind)
    if (r) navigate(`/sales/contracts/${r.id}`)
  }
  return (
    <>
      <PageBar
        fallback="/sales/contracts"
        label="Contracts"
        actions={
          <>
            <ContractActions act={act} row={c} page />
            {c.status === 'draft' && <CommandButton act={act} command="submitContract" input={{ id: c.id }} variant="accent" done="Sent for approval">Send for approval</CommandButton>}
            {newest && c.status === 'active' && w.may('reviseContract') && <Button variant="card" loading={act.busy === 'addendum'} onClick={() => void revise('addendum')}>Addendum</Button>}
            {newest && (c.status === 'active' || c.status === 'expired') && w.may('reviseContract') && <Button variant="accent" loading={act.busy === 'renewal'} onClick={() => void revise('renewal')}>Renew</Button>}
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-muted">{c.code} version {c.version}</p>
                <Headline>{w.accountName(c.accountId)}</Headline>
                <p className="mt-1 text-sm text-muted">{CONTRACT_TYPE.map[c.type]} · {w.villaName(c.villaId)}</p>
              </div>
              <StatusPill tone={CONTRACT_TONE[label] ?? 'neutral'}>{label}</StatusPill>
            </div>
            <FactGrid
              className="mt-4 grid-cols-2 lg:grid-cols-4"
              facts={[
                ['Valid', `${fullDay(c.from)} to ${fullDay(c.to)}`],
                ['Commitment', `${count(c.commitment)} nights`],
                ['Came in', `${count(done.actual)} nights${done.pct === null ? '' : `, ${percent(done.pct, { digits: 0 })}`}`],
                ['Rate code', c.rateCode || 'Not loaded yet'],
              ]}
            />
            {(c.status === 'active' || c.status === 'expired') && <p className="mt-3 rounded-panel bg-raised p-3 text-sm">{renewalAdvice(done.pct)}.</p>}
          </Card>
          {(c.status === 'waiting_dos' || c.status === 'waiting_gm') && <ContractDecision act={act} c={c} />}
          {c.status === 'sent' && w.may('activateContract') && (
            <Panel title="File the signed contract">
              <CommandForm
                act={act}
                command="activateContract"
                submit="Activate"
                done="Contract active"
                fields={[
                  { name: 'file', label: 'Signed contract', type: 'file', wide: true },
                  { name: 'signedOn', label: 'Signed on', type: 'date', value: w.today },
                  { name: 'rateCode', label: 'Rate code', value: c.rateCode, hint: 'Capitals, digits and dashes, for example CORP-SENTOSA.' },
                ]}
                input={async (v) => {
                  const file = await act.upload(v.file('file'))
                  if (!file) throw new Error('Attach the signed contract.')
                  return { id: c.id, file, signedOn: v.text('signedOn'), rateCode: v.text('rateCode') }
                }}
              />
            </Panel>
          )}
          <div className="no-scrollbar overflow-x-auto">
            <Tabs label="Contract" value={tab} onChange={(t) => f.set({ tab: t === 'terms' ? '' : t })} options={options(TABS) as { value: Tab; label: string }[]} />
          </div>
          {tab === 'terms' && (
            <Panel title="Terms">
              <FactGrid
                className="grid-cols-1 sm:grid-cols-2"
                facts={[
                  ['Source deal', deal ? <Link key="deal" to={`/sales/pipeline/${deal.id}`} className="text-accent-text hover:underline">{deal.name}</Link> : 'None'],
                  ['Owner', w.seatName(c.ownerId)],
                  ['Cancellation', c.cancellation],
                  ['Payment', c.payment],
                  ['Release', `${c.releaseDays} days ahead`],
                  ['Blackout', [...c.blackouts.map((b) => `${fullDay(b.from)} to ${fullDay(b.to)}`), c.blackout].filter(Boolean).join(', ') || 'None'],
                ]}
              />
            </Panel>
          )}
          {tab === 'rates' && (
            <Panel title="Rate lines">
              <DataTable
                label="Rate lines"
                rows={c.lines}
                rowKey={(l) => `${l.roomType}-${l.season}-${l.rate}`}
                columns={[
                  { key: 'room', header: 'Room type', cell: (l) => l.roomType },
                  { key: 'season', header: 'Season', cell: (l) => RATE_SEASON.map[l.season] },
                  { key: 'rate', header: 'Rate a night', align: 'right', cell: (l) => money(l.rate) },
                  { key: 'allotment', header: 'Allotment', align: 'right', cell: (l) => l.allotment || 'None' },
                ]}
              />
            </Panel>
          )}
          {tab === 'justification' && (
            <Panel title="Price justification">
              <p className="text-sm whitespace-pre-line">{c.justification || 'Not written yet. The approvers need it.'}</p>
            </Panel>
          )}
          {tab === 'documents' && (
            <Panel title="Documents">
              {c.signed ? <><p className="mb-3 text-sm">Signed {c.signedOn ? fullDay(c.signedOn) : ''}</p><AttachmentList files={[c.signed]} /></> : <p className="text-sm text-muted">The signed contract goes here once the DOS and the GM approve it.</p>}
              <FactGrid className="mt-5 grid-cols-1 border-t border-line pt-5 sm:grid-cols-3" facts={[['Rate code', c.rateCode || 'Not given yet'], ['PMS load', c.pms ? `${c.pms.status === 'synced' ? 'Loaded' : 'Failed'}, simulated` : 'Not loaded'], ['Loaded at', c.pms ? when(c.pms.at) : 'None']]} />
              {c.status === 'active' && <div className="mt-4"><CommandButton act={act} command="syncContract" input={{ id: c.id }} done="Simulated rate load finished">Load the rate in the PMS (simulated)</CommandButton></div>}
            </Panel>
          )}
          {tab === 'versions' && (
            <Panel title="Versions">
              <DataTable
                label="Versions"
                rows={versions}
                rowKey={(v) => v.id}
                columns={[
                  { key: 'version', header: 'Version', cell: (v) => <Link to={`/sales/contracts/${v.id}?tab=versions`} className={v.id === c.id ? 'font-semibold' : 'text-accent-text hover:underline'}>Version {v.version}</Link> },
                  { key: 'created', header: 'Created', cell: (v) => (v.history[0] ? when(v.history[0].at) : 'None') },
                  { key: 'status', header: 'Status', cell: (v) => CONTRACT_STATUS.map[v.status] },
                  { key: 'from', header: 'In force from', cell: (v) => fullDay(v.from) },
                  { key: 'to', header: 'Until', cell: (v) => fullDay(v.to) },
                ]}
              />
            </Panel>
          )}
          {tab === 'audit' && (
            <>
              <Panel title="Approvals">
                {c.approvals.length === 0 ? <p className="text-sm text-muted">Nobody decided yet.</p> : (
                  <DataTable
                    label="Approvals"
                    rows={c.approvals}
                    rowKey={(a) => a.at + a.step}
                    columns={[
                      { key: 'step', header: 'Step', cell: (a) => (a.step === 'dos' ? 'Director of Sales' : 'General Manager') },
                      { key: 'by', header: 'PIC', cell: (a) => a.by },
                      { key: 'due', header: 'Due', cell: () => (c.submittedOn ? fullDay(addDays(c.submittedOn, APPROVAL_DAYS)) : 'None') },
                      { key: 'decision', header: 'Decision', cell: (a) => <Tag tone={a.decision === 'approved' ? 'success' : 'warning'}>{a.decision === 'approved' ? 'Approved' : 'Sent back'}</Tag> },
                      { key: 'at', header: 'Time', cell: (a) => when(a.at) },
                      { key: 'reason', header: 'Reason', cell: (a) => a.reason || 'None' },
                    ]}
                  />
                )}
              </Panel>
              <Panel title="History">
                <Timeline entries={c.history} />
              </Panel>
            </>
          )}
        </div>
        <div className="space-y-4">
          <Panel title="Approval">
            <Steps label="Approval" steps={steps} />
          </Panel>
          <Panel title="Commitment">
            <p className="text-3xl font-semibold tabular">{done.pct === null ? 'N/A' : percent(done.pct, { digits: 0 })}</p>
            <p className="mb-3 text-sm text-muted">{count(done.actual)} of {count(c.commitment)} nights came in</p>
            <Meter value={done.pct} label="Commitment achieved" />
          </Panel>
        </div>
      </div>
    </>
  )
}

/** The signer's two choices; it shows only to the person whose step it is. */
export function ContractDecision({ act, c }: { act: SalesAct; c: SalesContract }) {
  const need = c.status === 'waiting_dos' ? 'dosm' : 'gm'
  const { me } = act.w
  if (me.position !== need && me.position !== 'admin') return <Panel title="Waiting for approval"><p className="text-sm text-muted">{need === 'dosm' ? 'The Director of Sales & Marketing signs next.' : 'The General Manager signs next.'}</p></Panel>
  return (
    <Panel title="Your decision" action={<CommandButton act={act} command="approveContract" id={c.id} input={{ id: c.id }} variant="accent" done="Approved">Approve</CommandButton>}>
      <p className="mb-4 text-sm">{c.justification}</p>
      <CommandForm act={act} command="returnContract" id={c.id} variant="card" submit="Send back" done="Sent back" fields={[{ name: 'reason', label: 'What to change', wide: true }]} input={(v) => ({ id: c.id, reason: v.text('reason') })} />
    </Panel>
  )
}
