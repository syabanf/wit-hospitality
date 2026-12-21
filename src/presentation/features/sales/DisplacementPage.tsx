import { useState } from 'react'
import { DECISION, type Decision, type DisplacementInput, type SalesGroup } from '@/domain/sales/model'
import { displacement, displacementIssues, latestDisplacement } from '@/domain/sales/rules'
import { fullDay } from '@/lib/dates'
import { cn } from '@/lib/cn'
import { money, moneyCompact, percent } from '@/lib/format'
import { Tag } from '../../ui/Badge'
import { DataTable } from '../../ui/DataTable'
import { Select } from '../../ui/Field'
import { FormValues, type FormField } from './formValues'
import { GroupShell } from './GroupShell'
import { CommandForm, Panel } from './kit'
import { options, useFilters, type SalesAct } from './useSales'

const NAMES = ['groupRooms', 'groupNights', 'groupRate', 'groupFb', 'transientRooms', 'transientNights', 'bar', 'transientFbPct'] as const
const read = (v: FormValues) => Object.fromEntries(NAMES.map((n) => [n, v.num(n)])) as Record<(typeof NAMES)[number], number>

/** S15: what the group earns against the guests it replaces, before costs, and the DOSM's decision. */
export default function DisplacementPage() {
  return <GroupShell part="displacement">{({ act, g }) => <Calculator key={g.displacements.length} act={act} g={g} />}</GroupShell>
}

function Calculator({ act, g }: { act: SalesAct; g: SalesGroup }) {
  const { w } = act
  const f = useFilters()
  const last = latestDisplacement(g)
  const picked = g.displacements.find((d) => String(d.version) === f.get('version'))
  const opened = picked ?? last
  const start: DisplacementInput = last ?? { groupRooms: g.rooms, groupNights: Math.max(1, g.nights), groupRate: 0, groupFb: 0, transientRooms: 0, transientNights: Math.max(1, g.nights), bar: 0, transientFbPct: 17 }
  const [draft, setDraft] = useState<DisplacementInput>(start)
  const early = g.status === 'enquiry' || g.status === 'prospect'
  const editing = early && w.may('saveDisplacement')
  const shown = editing && !picked ? draft : opened
  const field = (name: (typeof NAMES)[number], label: string, hint?: string): FormField => ({ name, label, type: 'number', value: start[name] || (last ? start[name] : ''), hint })
  return (
    <div className="space-y-4">
      <div className={cn('grid grid-cols-1 gap-4', editing && 'xl:grid-cols-2')}>
        {editing && (
          <Panel title={last ? 'Calculate again' : 'Calculate'}>
            <div onChange={(e) => { const form = (e.target as HTMLElement).closest('form'); if (form) setDraft(read(new FormValues(new FormData(form)))) }}>
              <CommandForm
                act={act}
                command="saveDisplacement"
                submit="Save and send to the DOSM"
                done="Displacement saved"
                fields={[
                  field('groupRooms', 'Group rooms a night'),
                  field('groupNights', 'Group nights'),
                  field('groupRate', 'Group rate a night'),
                  field('groupFb', 'Group food and drinks, total'),
                  field('transientRooms', 'Rooms it takes from other guests, a night'),
                  field('transientNights', 'Nights it takes'),
                  field('bar', 'BAR a night', 'The best rate open to the public on those dates.'),
                  { ...field('transientFbPct', 'Food and drinks other guests add, %'), value: start.transientFbPct },
                ]}
                input={(v) => ({ id: g.id, ...read(v) })}
              />
            </div>
          </Panel>
        )}
        {shown ? <Result act={act} d={shown} version={picked?.version} /> : <Panel title="No calculation yet"><p className="text-sm text-muted">The Revenue Manager calculates it here.</p></Panel>}
      </div>
      {last && !last.decision && early && w.may('decideDisplacement') && (
        <Panel title="Your decision">
          {displacementIssues(last, w.settings).length > 0 && <p className="mb-4 rounded-panel bg-warning-soft p-3 text-sm">{displacementIssues(last, w.settings).join(' ')} Accepting it is an exception and needs a reason.</p>}
          <CommandForm act={act} command="decideDisplacement" submit="Save decision" done="Decision saved" fields={[{ name: 'decision', label: 'Decision', type: 'select', options: options(DECISION.map) }, { name: 'reason', label: 'Reason', type: 'textarea' }]} input={(v) => ({ id: g.id, decision: v.pick<Decision>('decision'), reason: v.text('reason') })} />
        </Panel>
      )}
      {g.displacements.length > 0 && (
        <Panel title="Versions" action={g.displacements.length > 1 && <Select compact aria-label="Version" value={f.get('version')} options={[{ value: '', label: 'Latest version' }, ...g.displacements.map((d) => ({ value: String(d.version), label: `Version ${d.version}` }))]} onChange={(e) => f.set({ version: e.target.value })} />}>
          <DataTable
            label="Displacement versions"
            rows={picked ? [picked] : [...g.displacements].reverse()}
            rowKey={(d) => String(d.version)}
            columns={[
              { key: 'v', header: 'Version', cell: (d) => <span className="font-medium">Version {d.version}</span> },
              { key: 'group', header: 'Group revenue', align: 'right', cell: (d) => moneyCompact(displacement(d).group) },
              { key: 'other', header: 'Replaced', align: 'right', cell: (d) => moneyCompact(displacement(d).transient) },
              { key: 'net', header: 'Net', align: 'right', cell: (d) => moneyCompact(displacement(d).net) },
              { key: 'bar', header: 'Rate to BAR', align: 'right', cell: (d) => { const pct = displacement(d).barPct; return pct === null ? 'N/A' : percent(pct / 100, { digits: 0 }) } },
              { key: 'advice', header: 'Recommendation', cell: (d) => (displacementIssues(d, w.settings).length ? 'Review the rate' : 'Accept') },
              { key: 'decision', header: 'Decision', cell: (d) => (d.decision ? <><Tag tone={d.decision === 'accept' ? 'success' : 'warning'}>{DECISION.map[d.decision]}</Tag>{d.reason && <span className="block text-xs text-muted">{d.reason}</span>}</> : 'Waits for the DOSM') },
              { key: 'by', header: 'Approver', cell: (d) => d.decidedBy ?? 'DOSM' },
              { key: 'at', header: 'Date', cell: (d) => fullDay(d.at.slice(0, 10)) },
            ]}
          />
        </Panel>
      )}
    </div>
  )
}

/** The three bars of the sum: group revenue, what it replaces, and what is left. */
function Result({ act, d, version }: { act: SalesAct; d: DisplacementInput; version?: number }) {
  const r = displacement(d)
  if (!Number.isFinite(r.net)) return <Panel title="Result"><p className="text-sm text-muted">Fill in every number to see the result.</p></Panel>
  const issues = displacementIssues(d, act.w.settings)
  const top = Math.max(r.group, r.transient, 1)
  const pct = (n: number) => `${(Math.max(0, n) / top) * 100}%`
  const bars = [
    { label: 'Group revenue', value: r.group, left: '0%', width: pct(r.group), tone: 'bg-invert' },
    { label: 'Guests it replaces', value: -r.transient, left: pct(r.net), width: pct(Math.min(r.transient, r.group)), tone: 'bg-line-strong' },
    { label: 'Net contribution', value: r.net, left: '0%', width: pct(r.net), tone: r.net > 0 ? 'bg-success' : 'bg-accent' },
  ]
  return (
    <Panel title={version ? `Version ${version}, before costs` : 'Result, before costs'}>
      <p className={cn('text-3xl font-semibold tabular', r.net > 0 ? '' : 'text-accent-text')}>{money(r.net)}</p>
      <p className="mt-1 text-sm text-muted">Group rate is {r.barPct === null ? 'not comparable with' : `${percent(r.barPct / 100, { digits: 0 })} of`} BAR.</p>
      <ul className="mt-5 space-y-4">
        {bars.map((b) => (
          <li key={b.label}>
            <p className="flex justify-between gap-3 text-sm">
              <span>{b.label}</span>
              <span className="font-medium tabular">{money(b.value)}</span>
            </p>
            <div aria-hidden className="relative mt-1.5 h-3 rounded-full bg-raised">
              <div className={cn('absolute h-full rounded-full', b.tone)} style={{ left: b.left, width: b.width }} />
            </div>
          </li>
        ))}
      </ul>
      <p className={cn('mt-5 rounded-panel p-3 text-sm', issues.length ? 'bg-warning-soft' : 'bg-success-soft')}>{issues.length ? `Review the rate. ${issues.join(' ')}` : 'Accept: it earns more than it replaces and stays above the rate floor.'}</p>
    </Panel>
  )
}
