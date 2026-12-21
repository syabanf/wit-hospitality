import { useState } from 'react'
import type { SalesWorkspace } from '@/application/sales'
import { parseCsv } from '@/domain/sales/figures'
import type { RoomingInput, RoomingRow, SalesGroup } from '@/domain/sales/model'
import { holdsRooms, pickedUp, roomsHeld } from '@/domain/sales/rules'
import { toCsv } from '@/lib/csv'
import { addDays, eachDay, fullDay, shortDay } from '@/lib/dates'
import { count, money, percent, plural } from '@/lib/format'
import { seriesColor } from '../../charts/colors'
import { LineChart } from '../../charts/LineChart'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { DataTable } from '../../ui/DataTable'
import { Input, Select } from '../../ui/Field'
import { EmptyState } from '../../ui/States'
import { StatTile } from '../../ui/StatTile'
import { when } from '../relations/shared'
import { DialogButton, EditButton, RowButtons } from './actions'
import { ChartCard } from './ChartCard'
import type { FormField, FormValues } from './formValues'
import { GroupShell, type GroupProps } from './GroupShell'
import { CommandButton, CommandForm, Panel } from './kit'
import { roomTypeOptions, useFilters } from './useSales'

/** S18: who sleeps in the block, what is still unnamed, and what happens at cut-off. */
export default function RoomingPage() {
  return <GroupShell part="rooming">{(p) => <WithBlock {...p}><Rooming {...p} /></WithBlock>}</GroupShell>
}
export function CutOffPage() {
  return <GroupShell part="cut-off">{(p) => <WithBlock {...p}><CutOff {...p} /></WithBlock>}</GroupShell>
}
export function AttritionPage() {
  return <GroupShell part="attrition">{(p) => <WithBlock {...p}><Attrition {...p} /></WithBlock>}</GroupShell>
}

function WithBlock({ w, g, children }: GroupProps & { children: React.ReactNode }) {
  if (g.rooms === 0) return <EmptyState title="No room block">This event takes no rooms.</EmptyState>
  const held = roomsHeld(g)
  const named = pickedUp(g)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Held rooms" value={count(held)} hint={g.released ? `${g.released} released` : 'A night'} />
        <StatTile label="Picked up" value={count(named)} hint={held ? `${percent(named / held, { digits: 0 })} of the block` : 'No block left'} />
        <StatTile label="Remaining" value={count(Math.max(0, held - named))} hint="Release or keep at cut-off" />
        <StatTile label="Cut-off" value={shortDay(g.cutoff)} hint={g.cutoff < w.today ? 'Passed' : fullDay(g.cutoff)} />
      </div>
      {children}
    </div>
  )
}

const roomingFields = (w: SalesWorkspace, g: SalesGroup, r?: RoomingRow): FormField[] => [
  { name: 'guest', label: 'Guest', value: r?.guest },
  { name: 'roomType', label: 'Room type', type: 'select', options: roomTypeOptions(w, g.villaId), value: r?.roomType },
  { name: 'from', label: 'Check-in', type: 'date', value: r?.from ?? g.start.slice(0, 10) },
  { name: 'to', label: 'Check-out', type: 'date', value: r?.to ?? g.end.slice(0, 10) },
  { name: 'rooms', label: 'Rooms', type: 'number', value: r?.rooms ?? 1 },
]
const readRooming = (v: FormValues): RoomingInput => ({ guest: v.text('guest'), roomType: v.text('roomType'), from: v.text('from'), to: v.text('to'), rooms: v.num('rooms') })

const HEADERS = ['Guest', 'Room type', 'Check-in', 'Check-out', 'Rooms'] as const

function Rooming({ w, act, g }: GroupProps) {
  const f = useFilters()
  const open = g.status === 'definite'
  const held = roomsHeld(g)
  const start = g.start.slice(0, 10)
  const end = g.end.slice(0, 10)
  const synced = g.pms?.status === 'synced'
  const outside = (r: RoomingRow) => r.from < start || r.to > end
  const rows = g.rooming.filter((r) => (!f.get('type') || r.roomType === f.get('type')) && (!f.get('day') || (r.from <= f.get('day') && f.get('day') < r.to)) && (!f.get('state') || (f.get('state') === 'outside' ? outside(r) : f.get('state') === 'synced' ? synced : !synced)))
  const days = [...new Set(g.rooming.map((r) => r.addedOn))].sort()
  const line = days.length ? eachDay(addDays(days[0]!, -1), days.at(-1)! < w.today && w.today <= g.cutoff ? w.today : days.at(-1)!) : []
  const pickup = line.map((d) => g.rooming.filter((r) => r.addedOn <= d).reduce((n, r) => n + r.rooms, 0))
  return (
    <>
      <Panel
        title="Rooming list"
        action={
          <RowButtons>
            {open && w.may('importRooming') && <DialogButton title="Import a rooming list" hint="A CSV with one guest on each line. Nothing is saved until you import." label="Import">{(close) => <ImportNames w={w} act={act} g={g} close={close} />}</DialogButton>}
            {open && g.rooming.length > 0 && <CommandButton act={act} command="syncRooming" size="sm" input={{ id: g.id }} done="Simulated sync finished">Send to PMS (simulated)</CommandButton>}
          </RowButtons>
        }
      >
        <div className="mb-4 flex flex-wrap gap-2">
          <Select compact aria-label="Room type" value={f.get('type')} options={[{ value: '', label: 'All room types' }, ...roomTypeOptions(w, g.villaId)]} onChange={(e) => f.set({ type: e.target.value })} />
          <Select compact aria-label="Status" value={f.get('state')} options={[{ value: '', label: 'Any status' }, { value: 'synced', label: 'In the PMS' }, { value: 'pending', label: 'Not sent yet' }, { value: 'outside', label: 'Outside the block' }]} onChange={(e) => f.set({ state: e.target.value })} />
          <Input aria-label="Sleeping on" type="date" className="h-10" value={f.get('day')} onChange={(e) => f.set({ day: e.target.value })} />
          <p className="ml-auto self-center text-xs text-muted">{g.pms ? `PMS block ${g.pms.reference}, simulated ${when(g.pms.at)}` : 'Not sent to the PMS since the last change'}</p>
        </div>
        {rows.length === 0 ? <p className="text-sm text-muted">{g.rooming.length ? 'No guest matches these filters.' : 'No name yet.'}</p> : (
          <DataTable
            label="Rooming list"
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              { key: 'guest', header: 'Guest', cell: (r) => <span className="font-medium">{r.guest}</span> },
              { key: 'room', header: 'Room type', cell: (r) => r.roomType },
              { key: 'from', header: 'Check-in', cell: (r) => fullDay(r.from) },
              { key: 'to', header: 'Check-out', cell: (r) => <>{fullDay(r.to)}{outside(r) && <Tag tone="warning" className="ml-2">Outside the block</Tag>}</> },
              { key: 'rooms', header: 'Rooms', align: 'right', cell: (r) => r.rooms },
              { key: 'ref', header: 'PMS reference', cell: (r) => (g.pms ? `${g.pms.reference}-${g.rooming.indexOf(r) + 1}` : 'None') },
              { key: 'sync', header: 'Sync', cell: () => <Tag tone={synced ? 'success' : g.pms ? 'accent' : 'neutral'}>{synced ? 'Synced' : g.pms ? 'Failed' : 'Pending'}</Tag> },
              {
                key: 'x',
                header: '',
                align: 'right',
                cell: (r) =>
                  open && (
                    <RowButtons>
                      <EditButton act={act} name={r.guest} spec={{ command: 'editRooming', current: { ...r, id: g.id, rowId: r.id }, fields: roomingFields(w, g, r), input: (v) => ({ id: g.id, rowId: r.id, ...readRooming(v) }) }} />
                      <CommandButton act={act} command="removeRooming" id={r.id} size="sm" variant="soft" input={{ id: g.id, rowId: r.id }} done="Guest removed">Delete</CommandButton>
                    </RowButtons>
                  ),
              },
            ]}
          />
        )}
      </Panel>
      {open && held > pickedUp(g) && w.may('addRooming') && (
        <Panel title="Add a guest">
          <CommandForm act={act} command="addRooming" submit="Add" done="Guest added" fields={roomingFields(w, g)} input={(v) => ({ id: g.id, ...readRooming(v) })} />
        </Panel>
      )}
      {!open && <p className="text-sm text-muted">Names go in once the group is definite.</p>}
      <ChartCard w={w} title="Pickup against the block" note="Rooms named by the day they came in, beside the rooms held" data={{ head: ['Day', 'Named', 'Held'], rows: line.map((d, i) => [shortDay(d), pickup[i], held]) }}>
        <LineChart label="Pickup against the block" labels={line.map(shortDay)} max={Math.max(held, pickup.at(-1) ?? 0, 1)} format={count} series={[{ id: 'named', label: 'Named', values: pickup, color: seriesColor(1), area: true }, { id: 'held', label: 'Held', values: line.map(() => held), color: seriesColor(2), muted: true }]} />
      </ChartCard>
      <Panel title="Block pickup by night">
        <DataTable
          label="Block pickup by night"
          rows={eachDay(start, addDays(end, -1))}
          rowKey={(d) => d}
          columns={[
            { key: 'day', header: 'Night', cell: (d) => fullDay(d) },
            { key: 'held', header: 'Held', align: 'right', cell: () => held },
            { key: 'named', header: 'Picked up', align: 'right', cell: (d) => namedOn(g, d) },
            { key: 'left', header: 'Remaining', align: 'right', cell: (d) => Math.max(0, held - namedOn(g, d)) },
            { key: 'released', header: 'Released', align: 'right', cell: () => g.released },
          ]}
        />
      </Panel>
    </>
  )
}
const namedOn = (g: SalesGroup, day: string) => g.rooming.filter((r) => r.from <= day && day < r.to).reduce((n, r) => n + r.rooms, 0)

function ImportNames({ w, act, g, close }: GroupProps & { close: () => void }) {
  const [rows, setRows] = useState<{ row: RoomingInput; problem: string }[]>([])
  const types = roomTypeOptions(w, g.villaId).map((o) => o.value)
  async function open(file: File | undefined) {
    if (!file) return
    const [, ...lines] = parseCsv(await file.text())
    setRows(
      lines.map(([guest = '', type = '', from = '', to = '', rooms = '1']) => {
        const row: RoomingInput = { guest: guest.trim(), roomType: types.find((t) => t.toLowerCase() === type.trim().toLowerCase()) ?? '', from: from.trim(), to: to.trim(), rooms: Number(rooms) || 0 }
        return { row, problem: row.guest.length < 2 ? 'No guest name.' : !row.roomType ? `No room type is called “${type}”.` : !/^\d{4}-\d{2}-\d{2}$/.test(row.from) || !/^\d{4}-\d{2}-\d{2}$/.test(row.to) || row.to <= row.from ? 'Write dates as 2027-01-12, check-out after check-in.' : row.rooms < 1 ? 'Enter 1 room or more.' : '' }
      }),
    )
  }
  const good = rows.filter((r) => !r.problem)
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(toCsv(HEADERS, [['Guest name', types[0], g.start.slice(0, 10), g.end.slice(0, 10), 1]]))}`
  return (
    <div className="space-y-4">
      <a href={template} download="rooming-template.csv" className={buttonStyles({ variant: 'card', size: 'sm' })}>Download template</a>
      <Input type="file" aria-label="Rooming list CSV" accept=".csv,text/csv" className="h-auto py-3" onChange={(e) => void open(e.target.files?.[0])} />
      {rows.length > 0 && <DataTable label="Guests to import" rows={rows.map((r, i) => ({ ...r, i }))} rowKey={(r) => String(r.i)} columns={[{ key: 'guest', header: 'Guest', cell: (r) => r.row.guest || 'Empty' }, { key: 'type', header: 'Room type', cell: (r) => r.row.roomType || 'Unknown' }, { key: 'state', header: 'Check', cell: (r) => (r.problem ? <span className="text-danger">{r.problem}</span> : <Tag tone="success">Ready</Tag>) }]} />}
      {act.failed?.key === 'importRooming' && <p role="alert" className="text-sm font-medium text-danger">{Object.values(act.failed.errors)[0]}</p>}
      <Button variant="accent" disabled={good.length === 0} loading={act.busy === 'importRooming'} onClick={() => void act.run('importRooming', { id: g.id, rows: good.map((r) => r.row) }, 'Rooming list imported').then((r) => r && close())}>
        Import {plural(good.length, 'guest')}
      </Button>
    </div>
  )
}

function CutOff({ w, act, g }: GroupProps) {
  const left = roomsHeld(g) - pickedUp(g)
  const entries = g.history.filter((h) => /cut-off|released/i.test(h.label))
  return (
    <>
      {holdsRooms(g) && left > 0 ? (
        <Panel title={`${plural(left, 'room')} without a name`}>
          <CommandForm
            act={act}
            command="cutOff"
            submit="Save"
            done="Cut-off saved"
            fields={[
              { name: 'action', label: 'Unnamed rooms', type: 'select', options: [{ value: 'extend', label: 'Keep them longer' }, { value: 'release', label: `Release ${left} back to sale` }] },
              { name: 'cutoff', label: 'New cut-off', type: 'date', value: addDays(g.cutoff, 3), hint: 'Only when you keep them.' },
            ]}
            input={(v) => ({ id: g.id, action: v.pick<'release' | 'extend'>('action'), cutoff: v.text('cutoff') })}
          />
          {!w.may('cutOff') && <p className="text-sm text-muted">Reservation or Revenue decides at cut-off.</p>}
        </Panel>
      ) : (
        <EmptyState title="Nothing to decide">{left > 0 ? 'The block starts once the group is held.' : 'Every held room has a name.'}</EmptyState>
      )}
      {entries.length > 0 && (
        <Panel title="Earlier decisions">
          <DataTable label="Cut-off decisions" rows={[...entries].reverse()} rowKey={(h) => h.at + h.label} columns={[{ key: 'at', header: 'Time', cell: (h) => when(h.at) }, { key: 'by', header: 'By', cell: (h) => h.by }, { key: 'label', header: 'Decision', cell: (h) => h.label }, { key: 'note', header: 'Detail', cell: (h) => h.note || 'None' }]} />
        </Panel>
      )}
    </>
  )
}

function Attrition({ w, act, g }: GroupProps) {
  const a = g.attrition
  const open = g.status === 'definite' || g.status === 'actualized'
  return (
    <>
      <Panel title="Recorded attrition">
        {a ? <DataTable label="Attrition" rows={[a]} rowKey={() => 'attrition'} columns={[{ key: 'rooms', header: 'Rooms given back', cell: (x) => x.rooms }, { key: 'charge', header: 'Charge', align: 'right', cell: (x) => money(x.charge) }, { key: 'clause', header: 'Contract clause', cell: (x) => x.clause || 'None' }]} /> : <p className="text-sm text-muted">The client gave no rooms back.</p>}
      </Panel>
      {open && w.may('recordAttrition') && (
        <Panel title={a ? 'Correct it' : 'Record attrition'}>
          <CommandForm act={act} command="recordAttrition" submit="Save attrition" done="Attrition saved" fields={[{ name: 'rooms', label: 'Rooms given back', type: 'number', value: a?.rooms }, { name: 'charge', label: 'Charge', type: 'number', value: a?.charge ?? 0, hint: 'Take it from the contract; the console calculates no penalty.' }, { name: 'clause', label: 'Contract clause', wide: true, value: a?.clause }]} input={(v) => ({ id: g.id, rooms: v.num('rooms'), charge: v.num('charge'), clause: v.text('clause') })} />
        </Panel>
      )}
      {!open && <p className="text-sm text-muted">Attrition starts once the group is definite.</p>}
    </>
  )
}
