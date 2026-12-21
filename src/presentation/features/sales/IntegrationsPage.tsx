import type { SalesWorkspace } from '@/application/sales'
import { lastSync } from '@/domain/sales/figures'
import { CONNECTOR, CONNECTOR_INFO, type Connector, type IntegrationMapping, type IntegrationRun } from '@/domain/sales/model'
import { addDays, fullDay } from '@/lib/dates'
import { count, plural } from '@/lib/format'
import { StatusPill, Tag } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { StatTile } from '../../ui/StatTile'
import { when } from '../relations/shared'
import { DeleteButton, DialogButton, EditButton, RowButtons } from './actions'
import type { FormField, FormValues } from './formValues'
import { CommandButton, CommandForm, SalesPage, SalesTable } from './kit'
import { SyncChart } from './salesCharts'
import { accountOptions, DIRECTION, options, RUN_LABEL, RUN_TONE, useFilters, villaOptions, type SalesAct } from './useSales'

/** S36: the systems sales reads and writes. Every run is a simulation on the console's own records. */
export default function IntegrationsPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const day = (r: IntegrationRun) => r.startedAt.slice(0, 10)
        const base = w.runs.filter((r) => (!f.get('connector') || r.connector === f.get('connector')) && (!f.get('villa') || r.villaId === f.get('villa')) && (!f.get('from') || day(r) >= f.get('from')) && (!f.get('to') || day(r) <= f.get('to')))
        const status = f.get('status')
        const rows = base.filter((r) => !status || r.status === status)
        const pms = lastSync(w.runs, 'pms_read', w.today)
        const latest = CONNECTOR.keys.map((c) => ({ c, run: w.runs.filter((r) => r.connector === c).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0], ...lastSync(w.runs, c, w.today) }))
        const today = w.runs.filter((r) => day(r) === w.today)
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 rounded-card bg-warning-soft p-4 text-sm font-medium">Simulation only. No property system, finance system or platform is connected.</p>
              {w.may('syncConnector') && (
                <DialogButton title="Run a simulated sync" label="Run mock sync" size="md" variant="accent">
                  {(close) => (
                    <CommandForm
                      act={act}
                      command="syncConnector"
                      submit="Run it"
                      done="Simulated sync finished"
                      onDone={close}
                      fields={[
                        { name: 'connector', label: 'Connector', type: 'select', options: options(CONNECTOR.map) },
                        { name: 'villaId', label: 'Property', type: 'select', options: villaOptions(w) },
                        { name: 'from', label: 'From', type: 'date', value: addDays(w.today, -1) },
                        { name: 'to', label: 'To', type: 'date', value: w.today },
                        { name: 'at', label: 'Simulated clock', type: 'datetime-local', value: `${w.today}T06:00`, hint: 'The time the run gets in the history.' },
                      ]}
                      input={(v) => ({ connector: v.pick<Connector>('connector'), villaId: v.text('villaId'), from: v.text('from'), to: v.text('to'), at: v.text('at') && `${v.text('at')}:00` })}
                    />
                  )}
                </DialogButton>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label="Connectors" value={CONNECTOR.keys.length} hint="All simulated" />
              <StatTile label="Last property sync" value={pms.at ? pms.at.slice(11, 16) : 'Never'} hint={pms.at ? `${fullDay(pms.at.slice(0, 10))}${pms.stale ? ', stale' : ''}` : undefined} active={f.get('connector') === 'pms_read'} onClick={() => f.set({ connector: f.get('connector') === 'pms_read' ? '' : 'pms_read' })} />
              <StatTile label="Records read today" value={count(today.reduce((n, r) => n + r.read, 0))} hint={plural(today.length, 'run')} />
              <StatTile label="Runs with errors" value={base.filter((r) => r.status !== 'success').length} hint="Need a look" active={status === 'failed'} onClick={() => f.set({ status: status === 'failed' ? '' : 'failed' })} />
            </div>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {latest.map(({ c, run, at, stale }) => (
                <li key={c}><Card className="flex h-full flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold">{CONNECTOR.map[c]}</h2>
                    {run && <Tag tone={stale ? 'accent' : RUN_TONE[run.status]}>{stale ? 'Stale' : RUN_LABEL[run.status]}</Tag>}
                  </div>
                  <p className="mt-1 grow text-xs text-muted">{CONNECTOR_INFO[c].brings}</p>
                  <p className="mt-3 text-xs text-muted">{DIRECTION[CONNECTOR_INFO[c].direction]}. {CONNECTOR_INFO[c].every}.<br />Last success: {at ? when(at) : 'none'}</p>
                </Card></li>
              ))}
            </ul>
            <SalesTable
              label="Integration runs"
              f={f}
              today={w.today}
              rows={rows}
              total={w.runs.length}
              rowKey={(r) => r.id}
              href={(r) => `/sales/integrations/${r.id}`}
              exportName="integration-runs"
              part="admin"
              defaultSort={{ key: 'start', dir: 'desc' }}
              chips={[{ value: '', label: 'All', count: base.length }, ...(['success', 'partial', 'failed'] as const).map((s) => ({ value: s as string, label: RUN_LABEL[s], count: base.filter((r) => r.status === s).length }))]}
              selects={[
                { name: 'connector', label: 'Connector', options: options(CONNECTOR.map, 'All connectors') },
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
              ]}
              extra={
                <>
                  <Input aria-label="Run from" type="date" value={f.get('from')} onChange={(e) => f.set({ from: e.target.value })} className="h-10" />
                  <Input aria-label="Run until" type="date" value={f.get('to')} onChange={(e) => f.set({ to: e.target.value })} className="h-10" />
                </>
              }
              actions={(r) => (r.status !== 'success' && w.may('retryRun') ? <CommandButton act={act} command="retryRun" id={r.id} size="sm" variant="soft" input={{ id: r.id }} done="Run repeated">Retry</CommandButton> : null)}
              columns={[
                { key: 'connector', header: 'Connector', value: (r) => CONNECTOR.map[r.connector], cell: (r) => <>{CONNECTOR.map[r.connector]}<span className="block font-mono text-xs font-normal text-muted">{r.id}</span></> },
                { key: 'villa', header: 'Property', value: (r) => w.villaName(r.villaId), cell: (r) => w.villaName(r.villaId) },
                { key: 'direction', header: 'Direction', value: (r) => CONNECTOR_INFO[r.connector].direction, cell: (r) => DIRECTION[CONNECTOR_INFO[r.connector].direction], hide: 'xl' },
                { key: 'start', header: 'Started', value: (r) => r.startedAt, cell: (r) => when(r.startedAt) },
                { key: 'end', header: 'Ended', value: (r) => r.endedAt, cell: (r) => r.endedAt.slice(11, 19), hide: 'xl' },
                { key: 'read', header: 'Read', align: 'right', value: (r) => r.read, cell: (r) => count(r.read) },
                { key: 'written', header: 'Written', align: 'right', value: (r) => r.written, cell: (r) => count(r.written) },
                { key: 'errors', header: 'Errors', align: 'right', value: (r) => r.errors.length, cell: (r) => r.errors.length || 'None' },
                { key: 'good', header: 'Last success', value: (r) => lastSync(w.runs, r.connector, w.today, r.villaId).at, cell: (r) => { const at = lastSync(w.runs, r.connector, w.today, r.villaId).at; return at ? when(at) : 'Never' }, hide: 'xl' },
                { key: 'status', header: 'Status', value: (r) => r.status, cell: (r) => <StatusPill tone={RUN_TONE[r.status]}>{RUN_LABEL[r.status]}</StatusPill> },
              ]}
            />
            <Mappings w={w} act={act} />
            <SyncChart w={w} runs={base} />
          </div>
        )
      }}
    </SalesPage>
  )
}

function Mappings({ w, act }: { w: SalesWorkspace; act: SalesAct }) {
  // Its own search and paging stay out of the URL of the runs above.
  const fields = (m?: IntegrationMapping): FormField[] => [
    { name: 'connector', label: 'Connector', type: 'select', options: options(CONNECTOR.map), value: m?.connector },
    { name: 'villaId', label: 'Property', type: 'select', options: villaOptions(w), value: m?.villaId },
    { name: 'externalId', label: 'Profile number in that system', value: m?.externalId },
    { name: 'accountId', label: 'Sales account', type: 'select', options: accountOptions(w), value: m?.accountId },
    { name: 'from', label: 'Valid from', type: 'date', value: m?.from ?? w.today },
    { name: 'to', label: 'Valid until', type: 'date', value: m?.to ?? addDays(w.today, 365) },
  ]
  const read = (id: string | null) => (v: FormValues) => ({ id, connector: v.pick<Connector>('connector'), villaId: v.text('villaId'), externalId: v.text('externalId'), accountId: v.text('accountId') || null, from: v.text('from'), to: v.text('to') })
  return (
    <Card>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">Account mapping</h2>
        {w.may('saveMapping') && <DialogButton title="Map a profile to an account" label="Add a mapping" size="md">{(close) => <CommandForm act={act} command="saveMapping" submit="Save mapping" done="Mapping saved" fields={fields()} input={read(null)} onDone={close} />}</DialogButton>}
      </div>
      <p className="mb-4 text-sm text-muted">Production lands on the account its profile number points to. One number maps to one account in each property.</p>
      <ul className="divide-y divide-line">
        {w.mappings.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div className="min-w-0">
              <p><span className="font-mono text-xs">{m.externalId}</span> <span className="font-medium">{m.accountId ? w.accountName(m.accountId) : 'No account yet'}</span></p>
              <p className="text-xs text-muted">{CONNECTOR.map[m.connector]}, {w.villaName(m.villaId)}, {fullDay(m.from)} to {fullDay(m.to)}</p>
            </div>
            <RowButtons>
              <EditButton act={act} name={m.externalId} spec={{ command: 'saveMapping', current: m, fields: fields(m), input: read(m.id) }} />
              <DeleteButton act={act} name={m.externalId} command="deleteMapping" input={{ id: m.id }} effect="The next sync reports its account as unmapped." />
            </RowButtons>
          </li>
        ))}
      </ul>
    </Card>
  )
}
