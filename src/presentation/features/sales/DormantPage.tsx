import { useState } from 'react'
import { Link } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { ACCOUNT_STATUS, SEGMENT, type SalesAccount } from '@/domain/sales/model'
import { duplicatePairs, lastProduction, productionOf } from '@/domain/sales/rules'
import { addDays, daysBetween, fullDay, longMonth } from '@/lib/dates'
import { count, plural } from '@/lib/format'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { FactGrid } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { StatTile } from '../../ui/StatTile'
import { EmptyState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { DialogButton, RowButtons } from './actions'
import { CommandButton, CommandForm, Panel, SalesPage, SalesTable } from './kit'
import { ACCOUNT_TONE, ownerOptions, useFilters, villaOptions, type Filters, type SalesAct } from './useSales'

const METHODS = ['Telemarketing', 'Special offer', 'Familiarisation trip'].map((m) => ({ value: m, label: m }))

/** S07: accounts to win back, and pairs that look like one company. */
export default function DormantPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const manager = w.may('mergeAccounts')
        const dormant = w.accounts.filter((a) => a.status === 'dormant')
        const pairs = duplicatePairs(w.accounts)
        const tab = f.get('tab') === 'duplicates' ? 'duplicates' : 'dormant'
        const week = addDays(w.today, 7)
        const dueSoon = dormant.filter((a) => a.reactivation && a.reactivation.due <= week)
        return (
          <>
            <PageBar fallback="/sales/accounts" label="Accounts" />
            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatTile label="Dormant" value={dormant.length} hint={`${w.settings.dormantDays} days without production`} active={tab === 'dormant' && !f.get('status')} onClick={() => f.set({ tab: '', status: '' })} />
              <StatTile label="Due this week" value={dueSoon.length} hint="Reactivation plans" active={f.get('status') === 'soon'} onClick={() => f.set({ tab: '', status: f.get('status') === 'soon' ? '' : 'soon' })} />
              <StatTile label="Duplicates" value={pairs.length} hint={manager ? `${w.mergeRequests.length} asked for by the team` : 'A manager reviews them'} active={tab === 'duplicates'} onClick={() => f.set({ tab: 'duplicates' })} />
            </div>
            <Tabs className="mb-4" label="Queue" value={tab} onChange={(t) => f.set({ tab: t === 'dormant' ? '' : t })} options={[{ value: 'dormant', label: `Reactivation queue (${dormant.length})` }, { value: 'duplicates', label: `Duplicate review (${pairs.length})` }]} />
            {tab === 'dormant' ? <Queue w={w} act={act} f={f} dormant={dormant} week={week} /> : (
              <div className="space-y-4">
                {w.mergeRequests.length > 0 && <Requests w={w} act={act} />}
                {pairs.length === 0 && <EmptyState title="No duplicates">Accounts that share a name, NPWP, email or phone show here.</EmptyState>}
                {pairs.map((p) => <PairCard key={`${p.a.id}-${p.b.id}`} w={w} act={act} {...p} />)}
              </div>
            )}
          </>
        )
      }}
    </SalesPage>
  )
}

const INACTIVE = [{ value: '', label: 'Any time inactive' }, { value: '210', label: 'Over 210 days' }, { value: '270', label: 'Over 270 days' }, { value: '365', label: 'Over a year' }]

function Queue({ w, act, f, dormant, week }: { w: SalesWorkspace; act: SalesAct; f: Filters; dormant: readonly SalesAccount[]; week: string }) {
  const last = (a: SalesAccount) => lastProduction(a, w.production)
  const idle = (a: SalesAccount) => daysBetween(last(a).since, w.today)
  const base = dormant.filter((a) => (!f.get('q') || `${a.name} ${a.code}`.toLowerCase().includes(f.get('q').toLowerCase())) && (!f.get('villa') || a.villaId === f.get('villa')) && (!f.get('owner') || a.ownerId === f.get('owner')) && (!f.get('idle') || idle(a) > Number(f.get('idle'))))
  const tests: Record<string, (a: SalesAccount) => boolean> = { '': () => true, none: (a) => !a.reactivation, planned: (a) => a.reactivation !== null, soon: (a) => a.reactivation !== null && a.reactivation.due <= week }
  return (
    <SalesTable
      label="Dormant accounts"
      f={f}
      today={w.today}
      rows={base.filter(tests[f.get('status')] ?? tests['']!)}
      total={dormant.length}
      search="Company or ID"
      exportName="dormant-accounts"
              part="accounts"
      rowKey={(a) => a.id}
      href={(a) => `/sales/accounts/${a.id}`}
      defaultSort={{ key: 'idle', dir: 'desc' }}
      chips={(['', 'none', 'planned', 'soon'] as const).map((s) => ({ value: s as string, label: { '': 'All', none: 'No plan yet', planned: 'Planned', soon: 'Due this week' }[s], count: base.filter(tests[s]!).length }))}
      selects={[
        { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
        { name: 'owner', label: 'Owner', options: ownerOptions(w, 'All owners') },
        { name: 'idle', label: 'Days inactive', options: INACTIVE },
      ]}
      empty={<EmptyState title="No dormant account">{`An account goes dormant after ${w.settings.dormantDays} days without production.`}</EmptyState>}
      columns={[
        { key: 'name', header: 'Company', value: (a) => a.name, cell: (a) => <>{a.name} <span className="block font-mono text-xs font-normal text-muted">{a.code}</span></> },
        { key: 'owner', header: 'Owner', value: (a) => w.seatName(a.ownerId), cell: (a) => w.seatName(a.ownerId) },
        { key: 'last', header: 'Last production', value: (a) => last(a).since, cell: (a) => (last(a).month ? longMonth(`${last(a).month}-01`) : 'None') },
        { key: 'idle', header: 'Days inactive', align: 'right', value: idle, cell: idle },
        { key: 'method', header: 'Method', value: (a) => a.reactivation?.method, cell: (a) => a.reactivation?.method ?? 'Not planned' },
        { key: 'due', header: 'Reactivation due', value: (a) => a.reactivation?.due, cell: (a) => (a.reactivation ? <span className={a.reactivation.due < w.today ? 'font-medium text-accent-text' : ''}>{fullDay(a.reactivation.due)}</span> : 'None') },
        { key: 'status', header: 'Status', value: (a) => ACCOUNT_STATUS.map[a.status], cell: (a) => <StatusPill tone={ACCOUNT_TONE[a.status]}>{ACCOUNT_STATUS.map[a.status]}</StatusPill> },
      ]}
      actions={(a) => (
        <RowButtons>
          {w.may('planReactivation') && (
            <DialogButton title={`Win back ${a.name}`} label={a.reactivation ? 'Change plan' : 'Plan'} hint={`Within ${w.settings.reactivationDays} days.`}>
              {(close) => <CommandForm act={act} command="planReactivation" id={a.id} submit="Save plan" done="Reactivation planned" onDone={close} fields={[{ name: 'method', label: 'Method', type: 'select', options: METHODS, value: a.reactivation?.method }, { name: 'due', label: 'Next action due', type: 'date', value: a.reactivation?.due ?? week }]} input={(v) => ({ id: a.id, method: v.text('method'), due: v.text('due') })} />}
            </DialogButton>
          )}
          {a.reactivation && w.may('finishReactivation') && (
            <DialogButton title={`Result for ${a.name}`} label="Result">
              {(close) => <CommandForm act={act} command="finishReactivation" id={a.id} submit="Save result" done="Reactivation finished" onDone={close} fields={[{ name: 'result', label: 'Outcome', type: 'select', options: [{ value: 'active', label: 'Active again' }, { value: 'closed', label: 'Close the account' }] }, { name: 'note', label: 'What the client said' }]} input={(v) => ({ id: a.id, result: v.pick<'active' | 'closed'>('result'), note: v.text('note') })} />}
            </DialogButton>
          )}
        </RowButtons>
      )}
    />
  )
}

/** Merges the team asked for; a manager compares the pair below or keeps the two apart. */
function Requests({ w, act }: { w: SalesWorkspace; act: SalesAct }) {
  return (
    <Panel title="Merge requests">
      <DataTable
        label="Merge requests"
        rows={w.mergeRequests}
        rowKey={(m) => m.id}
        columns={[
          { key: 'a', header: 'Candidate A', cell: (m) => <Link className="font-medium hover:underline" to={`/sales/accounts/${m.accountId}`}>{w.accountName(m.accountId)}</Link> },
          { key: 'b', header: 'Candidate B', cell: (m) => <Link className="font-medium hover:underline" to={`/sales/accounts/${m.otherId}`}>{w.accountName(m.otherId)}</Link> },
          { key: 'reason', header: 'Match reason', cell: (m) => m.reason },
          { key: 'by', header: 'Asked by', cell: (m) => `${m.by}, ${fullDay(m.at.slice(0, 10))}` },
          { key: 'actions', header: '', align: 'right', cell: (m) => <CommandButton act={act} command="dismissMerge" id={m.id} size="sm" input={{ id: m.id }} done="Kept apart">Keep apart</CommandButton> },
        ]}
      />
    </Panel>
  )
}

function PairCard({ w, act, a, b, match }: { w: SalesWorkspace; act: SalesAct; a: SalesAccount; b: SalesAccount; match: string[] }) {
  const [keep, setKeep] = useState(a.id)
  const gone = keep === a.id ? b : a
  const links = (x: SalesAccount) => w.activities.filter((r) => r.accountId === x.id).length + w.opportunities.filter((r) => r.accountId === x.id).length + w.groups.filter((r) => r.accountId === x.id).length + w.contracts.filter((r) => r.accountId === x.id).length
  return (
    <Card>
      <p className="mb-3 text-sm text-muted">Same {match.join(', ')}</p>
      <div role="radiogroup" aria-label="Account to keep" className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {[a, b].map((x) => (
          <div key={x.id} className={`rounded-panel border p-4 ${keep === x.id ? 'border-accent' : 'border-line'}`}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <Link to={`/sales/accounts/${x.id}`} className="font-semibold hover:underline">
                {x.name}
              </Link>
              <Button size="sm" role="radio" aria-checked={keep === x.id} variant={keep === x.id ? 'solid' : 'soft'} onClick={() => setKeep(x.id)}>
                {keep === x.id ? 'Keeps' : 'Keep this'}
              </Button>
            </div>
            <FactGrid className="grid-cols-2" facts={[['Code', x.code], ['Type', SEGMENT.map[x.segment]], ['NPWP', x.npwp || 'Not on file'], ['Owner', w.seatName(x.ownerId)], ['Contact', x.contacts[0]?.name ?? 'None'], ['Email', x.contacts[0]?.email || 'None'], ['Phone', x.contacts[0]?.phone || 'None'], ['Property', w.villaName(x.villaId)], ['Status', ACCOUNT_STATUS.map[x.status]], ['Room nights', count(productionOf(x.id, w.production).roomNights)]]} />
          </div>
        ))}
      </div>
      <p className="my-4 text-sm">
        {gone.name} ({gone.code}) closes. Its {plural(links(gone), 'record')}, contacts and production move to the one you keep.
      </p>
      <CommandForm act={act} command="mergeAccounts" id={`${a.id}${b.id}`} submit="Merge" done="Accounts merged" fields={[{ name: 'reason', label: 'Why they are the same company', wide: true }]} input={(v) => ({ keepId: keep, closeId: gone.id, reason: v.text('reason') })} />
    </Card>
  )
}
