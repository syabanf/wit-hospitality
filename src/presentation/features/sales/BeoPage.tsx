import { useState } from 'react'
import { Plus, Printer, Trash2 } from 'lucide-react'
import type { Beo, BeoLine, SalesGroup } from '@/domain/sales/model'
import type { SalesWorkspace } from '@/application/sales'
import { addDays, fullDay } from '@/lib/dates'
import { count } from '@/lib/format'
import { Tag } from '../../ui/Badge'
import { BrandMark } from '../../ui/BrandMark'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { Input, Select } from '../../ui/Field'
import { FactGrid } from '../../ui/Headline'
import { EmptyState } from '../../ui/States'
import { AttachmentList } from '../shared/Attachments'
import { when } from '../relations/shared'
import { FormValues } from './formValues'
import { GroupShell, type GroupProps } from './GroupShell'
import { CommandForm, Panel } from './kit'
import { useFilters } from './useSales'

const SETUPS = ['Classroom', 'Theatre', 'U-shape', 'Boardroom', 'Round tables', 'Cocktail', 'Garden ceremony'].map((v) => ({ value: v, label: v }))
type Sheet = Pick<Beo, 'menu' | 'setup' | 'av' | 'schedule'>

/** S17: the banquet event order, written beside the sheet it prints. */
export default function BeoPage() {
  return <GroupShell part="beo">{(p) => <Builder key={p.g.beo?.version ?? 0} {...p} />}</GroupShell>
}

function Builder({ w, act, g }: GroupProps) {
  const b = g.beo
  const f = useFilters()
  const versions = b ? [b, ...[...g.oldBeos].reverse()] : []
  const old = versions.find((v) => String(v.version) === f.get('version') && v !== b)
  const mayEdit = g.status === 'definite' && w.may('saveBeo')
  const [draft, setDraft] = useState<Sheet>(b ?? { menu: g.fbNeeds, setup: 'Classroom', av: '', schedule: [{ time: g.start.slice(11, 16), end: '', activity: 'Registration', pic: '' }] })
  const rows = draft.schedule
  const patch = (i: number, change: Partial<BeoLine>) => setDraft({ ...draft, schedule: rows.map((r, n) => (n === i ? { ...r, ...change } : r)) })
  const due = addDays(g.start.slice(0, 10), -w.settings.beoDays)
  if (!b && !mayEdit) return <EmptyState title="No BEO yet">{g.status === 'definite' ? 'Banquet writes it here.' : 'It starts once the group is definite.'}</EmptyState>
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        {mayEdit && !old && (
          <Panel title={b ? 'Change the BEO' : 'Write the BEO'} className="print:hidden">
            {b?.signed && <p className="mb-4 rounded-panel bg-warning-soft p-3 text-sm">A new version needs the client’s signature again.</p>}
            <div
              onChange={(e) => {
                const form = (e.target as HTMLElement).closest('form')
                if (!form) return
                const v = new FormValues(new FormData(form))
                setDraft((d) => ({ ...d, menu: v.text('menu'), setup: v.text('setup'), av: v.text('av') }))
              }}
            >
              <CommandForm
                act={act}
                command="saveBeo"
                submit={b ? `Save as version ${b.version + 1}` : 'Save BEO'}
                done="BEO saved"
                fields={[
                  { name: 'setup', label: 'Room setup', type: 'select', options: SETUPS, value: draft.setup },
                  { name: 'av', label: 'Sound and screen', value: draft.av },
                  { name: 'menu', label: 'Menu', type: 'textarea', value: draft.menu },
                ]}
                input={(v) => ({ id: g.id, menu: v.text('menu'), setup: v.text('setup'), av: v.text('av'), schedule: rows })}
              >
                <fieldset className="space-y-3 rounded-panel bg-raised p-4">
                  <legend className="sr-only">Run of the day</legend>
                  <p className="text-sm font-medium">Run of the day</p>
                  {rows.map((r, i) => (
                    <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:grid-cols-[7rem_7rem_1fr_1fr_auto]">
                      <Input aria-label={`Start, line ${i + 1}`} type="time" value={r.time} onChange={(e) => patch(i, { time: e.target.value })} />
                      <Input aria-label={`End, line ${i + 1}`} type="time" value={r.end} onChange={(e) => patch(i, { end: e.target.value })} />
                      <Button size="icon" variant="ghost" aria-label={`Remove line ${i + 1}`} disabled={rows.length === 1} className="sm:order-last" onClick={() => setDraft({ ...draft, schedule: rows.filter((_, n) => n !== i) })}>
                        <Trash2 aria-hidden className="size-4" />
                      </Button>
                      <Input aria-label={`Activity, line ${i + 1}`} placeholder="Activity" className="col-span-3 sm:col-span-1" value={r.activity} onChange={(e) => patch(i, { activity: e.target.value })} />
                      <Input aria-label={`PIC, line ${i + 1}`} placeholder="PIC" className="col-span-3 sm:col-span-1" value={r.pic} onChange={(e) => patch(i, { pic: e.target.value })} />
                    </div>
                  ))}
                  <Button size="sm" variant="card" onClick={() => setDraft({ ...draft, schedule: [...rows, { time: '', end: '', activity: '', pic: '' }] })}>
                    <Plus aria-hidden className="size-4" /> Add line
                  </Button>
                </fieldset>
              </CommandForm>
            </div>
          </Panel>
        )}
        <Document w={w} g={g} sheet={old ?? (mayEdit ? draft : b!)} version={old ?? b} />
      </div>
      {b && !b.signed && (
        <Panel title="File the signed BEO" className="print:hidden">
          <CommandForm
            act={act}
            command="signBeo"
            submit="File signed BEO"
            done="Signed BEO filed"
            fields={[
              { name: 'file', label: 'Signed BEO', type: 'file', hint: `The client signs by ${fullDay(due)}.` },
              { name: 'signedOn', label: 'Signature date', type: 'date', value: w.today },
            ]}
            input={async (v) => {
              const file = await act.upload(v.file('file'))
              if (!file) throw new Error('Attach the signed BEO.')
              return { id: g.id, file, signedOn: v.text('signedOn') }
            }}
          />
        </Panel>
      )}
      {versions.length > 0 && (
        <Panel title="BEO versions" className="print:hidden" action={versions.length > 1 && <Select compact aria-label="Version" value={f.get('version')} options={[{ value: '', label: 'Current version' }, ...versions.slice(1).map((v) => ({ value: String(v.version), label: `Version ${v.version}` }))]} onChange={(e) => f.set({ version: e.target.value })} />}>
          <DataTable
            label="BEO versions"
            rows={versions}
            rowKey={(v) => String(v.version)}
            columns={[
              { key: 'version', header: 'Version', cell: (v) => <span className="font-medium">Version {v.version}</span> },
              { key: 'at', header: 'Created', cell: (v) => when(v.at) },
              { key: 'by', header: 'Owner', cell: (v) => v.by },
              { key: 'signed', header: 'Signature', cell: (v) => (v.signedOn ? <Tag tone="success">Signed {fullDay(v.signedOn)}</Tag> : v === b ? <Tag tone={due < w.today ? 'accent' : 'warning'}>Waiting</Tag> : 'Replaced') },
              { key: 'due', header: 'Due', cell: () => fullDay(due) },
              { key: 'file', header: 'File', cell: (v) => (v.signed ? <AttachmentList files={[v.signed]} /> : 'None') },
            ]}
          />
        </Panel>
      )}
    </div>
  )
}

/** The sheet as it prints. */
function Document({ w, g, sheet, version }: { w: SalesWorkspace; g: SalesGroup; sheet: Sheet; version: Beo | null }) {
  const spaces = w.holds.filter((h) => h.groupId === g.id).map((h) => w.spaces.find((s) => s.id === h.spaceId)?.name).filter(Boolean)
  return (
    <Card className="print:shadow-none">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <BrandMark />
          <h2 className="mt-4 text-xl font-semibold tracking-tight">{g.name}</h2>
          <p className="text-sm text-muted">Banquet event order, {g.code}{version ? `, version ${version.version}` : ', not saved yet'}</p>
        </div>
        <Button size="sm" variant="card" className="print:hidden" onClick={() => window.print()}>
          <Printer aria-hidden className="size-4" /> Print or save PDF
        </Button>
      </div>
      <FactGrid className="grid-cols-2" facts={[['Client', w.accountName(g.accountId)], ['Property', w.villaName(g.villaId)], ['Start', when(g.start)], ['End', when(g.end)], ['Function space', spaces.join(', ') || 'Not held yet'], ['People', count(g.pax)], ['Setup', sheet.setup || 'Not set'], ['Sound and screen', sheet.av || 'None']]} />
      <h3 className="mt-5 text-sm font-semibold">Menu</h3>
      <p className="mt-1 text-sm whitespace-pre-line">{sheet.menu || 'Not written yet'}</p>
      <h3 className="mt-5 mb-1 text-sm font-semibold">Run of the day</h3>
      <DataTable
        label="Run of the day"
        rows={sheet.schedule.map((r, i) => ({ ...r, i }))}
        rowKey={(r) => String(r.i)}
        columns={[
          { key: 'time', header: 'Start', cell: (r) => r.time || 'None' },
          { key: 'end', header: 'End', cell: (r) => r.end || 'None' },
          { key: 'activity', header: 'Activity', cell: (r) => r.activity || 'None' },
          { key: 'pic', header: 'PIC', cell: (r) => r.pic || 'Banquet' },
        ]}
      />
      <p className="mt-8 border-t border-line pt-3 text-sm">Client signature: {version?.signedOn ? `signed ${fullDay(version.signedOn)}` : 'waiting'}</p>
    </Card>
  )
}
