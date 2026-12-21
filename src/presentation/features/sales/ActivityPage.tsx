import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { MapPin } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { weekOf } from '@/domain/sales/rules'
import { ACTIVITY_TYPE, OUTCOME, PRIORITY, type Activity, type Outcome } from '@/domain/sales/model'
import { addDays, fullDay } from '@/lib/dates'
import { money } from '@/lib/format'
import { StatusPill, Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { FactGrid, Headline } from '../../ui/Headline'
import { DataTable } from '../../ui/DataTable'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { PageBar } from '../../ui/PageBar'
import { AttachmentList } from '../shared/Attachments'
import { when } from '../relations/shared'
import { CommandButton, CommandForm, Missing, Panel, SalesPage } from './kit'
import { ActivityActions } from './records'
import { options, useFilters, type SalesAct } from './useSales'

/** S09: one call or visit, its check-in, result, next step and claim. */
export default function ActivityPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const a = w.activities.find((x) => x.id === id)
        return (
          <>
            <PageBar fallback="/sales/activities" label="Activities" actions={a && <ActivityActions act={act} row={a} page />} />
            {a ? <Detail w={w} act={act} a={a} /> : <Missing what="activity" />}
          </>
        )
      }}
    </SalesPage>
  )
}

interface Props {
  w: SalesWorkspace
  act: SalesAct
  a: Activity
}

const PLAN = { submitted: 'Waiting for review', approved: 'Approved', returned: 'Sent back' } as const

function Detail({ w, act, a }: Props) {
  const f = useFilters()
  const deal = w.opportunities.find((o) => o.id === a.opportunityId)
  const needsCheckIn = a.type === 'visit' && !a.checkIn
  const account = w.accounts.find((x) => x.id === a.accountId)
  const contact = account?.contacts.find((c) => c.id === a.contactId)
  const plan = w.weekPlans.find((p) => p.ownerId === a.ownerId && p.week === weekOf(a.at))
  const evidence = a.type !== 'call'
  const tabs = [
    { value: 'details', label: 'Activity details' },
    { value: 'evidence', label: 'Visit evidence' },
    { value: 'expense', label: 'Expense' },
    { value: 'history', label: 'History' },
  ]
  const tab = tabs.find((t) => t.value === f.get('tab'))?.value ?? 'details'
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs text-muted">{a.code}</p>
            <Headline>{`${ACTIVITY_TYPE.map[a.type]}: ${w.accountName(a.accountId)}`}</Headline>
          </div>
          <div className="flex flex-wrap gap-2">
            <Tag tone={a.priority === 'high' ? 'accent' : 'neutral'}>{PRIORITY.map[a.priority]} priority</Tag>
            <StatusPill tone={a.doneAt ? 'success' : 'neutral'}>{a.outcome ? OUTCOME.map[a.outcome] : 'Planned'}</StatusPill>
          </div>
        </div>
        <FactGrid
          className="mt-4 grid-cols-2 lg:grid-cols-4"
          facts={[
            ['When', when(a.at)],
            ['Owner', w.seatName(a.ownerId)],
            ['Account', <Link key="account" className="text-accent-text hover:underline" to={`/sales/accounts/${a.accountId}`}>{w.accountName(a.accountId)}</Link>],
            ['PIC', contact ? `${contact.name}, ${contact.position}` : 'None'],
            ['Property', w.villaName(account?.villaId ?? '')],
            ['Weekly plan', plan ? PLAN[plan.status] : 'Not submitted'],
            ['Objective', a.objective || 'None'],
            ['Next step due', a.followUp ? `${fullDay(a.followUp.due)}${a.followUp.time && `, ${a.followUp.time}`}` : 'None'],
          ]}
        />
        {deal && (
          <p className="mt-3 text-sm">
            Opened the deal{' '}
            <Link to={`/sales/pipeline/${deal.id}`} className="font-medium text-accent-text hover:underline">
              {deal.name}
            </Link>
          </p>
        )}
      </Card>
      <div className="no-scrollbar overflow-x-auto">
        <Tabs label="Activity" value={tab} onChange={(t) => f.set({ tab: t === 'details' ? '' : t })} options={tabs} />
      </div>
      {tab === 'details' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {a.doneAt ? (
            <Panel title="Result">
              <p className="text-sm">{a.result}</p>
              <p className="mt-2 text-xs text-muted">Recorded {when(a.doneAt)}</p>
            </Panel>
          ) : (
            w.may('logOutcome') && (
              <Panel title="Record the result">
                {needsCheckIn ? (
                  <p className="text-sm text-muted">Check in at the client first, on the tab Visit evidence.</p>
                ) : (
                  <CommandForm
                    act={act}
                    command="logOutcome"
                    submit="Complete activity"
                    done="Result saved"
                    fields={[
                      { name: 'outcome', label: 'Outcome', type: 'select', options: options(OUTCOME.map), hint: 'Opportunity opens a deal in the pipeline.' },
                      { name: 'action', label: 'Next step' },
                      { name: 'due', label: 'Next step due', type: 'date', value: addDays(w.today, 1) },
                      { name: 'time', label: 'Time', type: 'time', value: '10:00' },
                      { name: 'result', label: 'What came out of it', type: 'textarea', value: a.result },
                    ]}
                    input={(v) => ({ id: a.id, outcome: v.pick<Outcome>('outcome'), result: v.text('result'), action: v.text('action'), due: v.text('due'), time: v.text('time') })}
                  >
                    <Button variant="card" size="sm" loading={act.busy === 'saveActivityDraft'} onClick={(e) => { const form = e.currentTarget.form; if (form) void act.run('saveActivityDraft', { id: a.id, result: String(new FormData(form).get('result') ?? '') }, 'Draft saved') }}>
                      Save draft
                    </Button>
                  </CommandForm>
                )}
              </Panel>
            )
          )}
          {a.followUp ? <FollowUpCard w={w} act={act} a={a} /> : <Panel title="Next step"><p className="text-sm text-muted">The result names the next step and its date.</p></Panel>}
        </div>
      )}
      {tab === 'evidence' && (
        <div className="space-y-4">
          {!evidence && <EmptyState title="Calls need no evidence">Visits, site inspections and entertainment check in with a location and a photo.</EmptyState>}
          {evidence && !a.doneAt && !a.checkIn && <CheckIn act={act} a={a} />}
          {evidence && a.doneAt && !a.checkIn && <EmptyState title="No check-in">Nobody checked in for this activity.</EmptyState>}
          {a.checkIn && (
            <Panel title="Check-in">
              <FactGrid className="grid-cols-1 sm:grid-cols-3" facts={[['Time', when(a.checkIn.at)], ['Latitude', a.checkIn.lat.toFixed(5)], ['Longitude', a.checkIn.lng.toFixed(5)]]} />
              {a.photo ? <div className="mt-3"><AttachmentList files={[a.photo]} /></div> : <p className="mt-3 text-sm text-muted">No photo.</p>}
            </Panel>
          )}
        </div>
      )}
      {tab === 'expense' && (a.type === 'entertainment' ? (a.doneAt ? <Expense w={w} act={act} a={a} /> : <EmptyState title="Record the result first">A claim needs the result of the entertainment.</EmptyState>) : <EmptyState title="No claim">Only entertainment has an expense claim.</EmptyState>)}
      {tab === 'history' && (
        <Panel title="History">
          <DataTable
            label="History"
            rows={[...a.history].reverse()}
            rowKey={(h) => `${h.at}-${h.label}`}
            columns={[
              { key: 'at', header: 'Time', cell: (h) => when(h.at) },
              { key: 'by', header: 'Actor', cell: (h) => h.by },
              { key: 'label', header: 'Action', cell: (h) => h.label },
              { key: 'note', header: 'Result', cell: (h) => h.note || 'None' },
              { key: 'due', header: 'Next due', cell: () => (a.followUp ? fullDay(a.followUp.due) : 'None') },
            ]}
          />
        </Panel>
      )}
    </div>
  )
}

function CheckIn({ act, a }: { act: SalesAct; a: Activity }) {
  const [photo, setPhoto] = useState<File | null>(null)
  const [problem, setProblem] = useState('')
  if (!act.w.may('checkIn')) return null

  function locate() {
    setProblem('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => void act.run('checkIn', async () => ({ id: a.id, lat: coords.latitude, lng: coords.longitude, photo: await act.upload(photo) }), 'Checked in'),
      () => setProblem('The browser did not share your location. Allow location for this site, then try again.'),
      { enableHighAccuracy: true, timeout: 15_000 },
    )
  }
  return (
    <Panel title="Check in at the client">
      <div className="space-y-3">
        <label className="block text-sm font-medium">
          Photo of the visit
          <input type="file" accept="image/*" capture="environment" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="mt-2 block w-full rounded-panel border border-dashed border-line-strong p-3 text-sm font-normal" />
        </label>
        <Button variant="accent" loading={act.busy === 'checkIn'} onClick={locate}>
          <MapPin aria-hidden className="size-4" /> Check in here
        </Button>
        {problem && <p role="alert" className="text-sm font-medium text-danger">{problem}</p>}
      </div>
    </Panel>
  )
}

/** The next step of an activity: finish it, or move it with a reason. */
function FollowUpCard({ w, act, a }: Props) {
  const n = a.followUp!
  const [moving, setMoving] = useState(false)
  return (
    <Panel title="Next step">
      <p className="font-medium">{n.action}</p>
      <p className={`text-sm ${!n.doneAt && n.due < w.today ? 'font-medium text-accent-text' : 'text-muted'}`}>{n.doneAt ? `Done: ${n.note}` : `Due ${fullDay(n.due)}`}</p>
      {!n.doneAt && w.may('completeFollowUp') && (
        <div className="mt-4 space-y-3">
          {moving ? (
            <CommandForm act={act} command="moveFollowUp" id={a.id} submit="Move it" done="Follow-up moved" fields={[{ name: 'due', label: 'New date', type: 'date', value: addDays(w.today, 1) }, { name: 'time', label: 'Time', type: 'time', value: n.time }, { name: 'reason', label: 'Reason' }]} input={(v) => ({ id: a.id, due: v.text('due'), time: v.text('time'), reason: v.text('reason') })} onDone={() => setMoving(false)} />
          ) : (
            <CommandForm act={act} command="completeFollowUp" id={a.id} submit="Mark done" done="Follow-up done" fields={[{ name: 'note', label: 'What you did', wide: true }]} input={(v) => ({ id: a.id, note: v.text('note') })} />
          )}
          <Button size="sm" variant="ghost" onClick={() => setMoving(!moving)}>
            {moving ? 'Finish it instead' : 'Move to another day'}
          </Button>
        </div>
      )}
    </Panel>
  )
}

function Expense({ w, act, a }: Props) {
  const e = a.expense
  return (
    <Panel title="Entertainment claim">
      {e && (
        <div className="space-y-3">
          <FactGrid className="grid-cols-1 sm:grid-cols-3" facts={[['Claim', `EXP-${a.code.slice(4)}`], ['Amount', money(e.amount)], ['Finance', { submitted: 'Waiting', approved: 'Approved', rejected: 'Refused' }[e.status]]]} />
          {e.receipt && <AttachmentList files={[e.receipt]} />}
          {e.status === 'submitted' && (
            <div className="flex gap-2">
              <CommandButton act={act} command="decideExpense" variant="accent" input={{ id: a.id, approve: true }} done="Claim approved">Approve</CommandButton>
              <CommandButton act={act} command="decideExpense" id="-no" input={{ id: a.id, approve: false }} done="Claim refused">Refuse</CommandButton>
            </div>
          )}
        </div>
      )}
      {(!e || e.status === 'rejected') && w.may('claimExpense') && (
        <CommandForm act={act} command="claimExpense" submit="Send to Finance" done="Claim sent" fields={[{ name: 'amount', label: 'Amount', type: 'number' }, { name: 'receipt', label: 'Receipt', type: 'file' }]} input={async (v) => ({ id: a.id, amount: v.num('amount'), receipt: await act.upload(v.file('receipt')) })} />
      )}
    </Panel>
  )
}
