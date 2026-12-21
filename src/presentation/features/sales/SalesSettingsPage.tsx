import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { FIXED_MASTER, MASTER, STAGE, TIERS, type MasterItem, type MasterKind, type SalesSettings } from '@/domain/sales/model'
import { masterUsage } from '@/domain/sales/rules'
import { fullDay } from '@/lib/dates'
import { count, plural } from '@/lib/format'
import { StatusPill } from '../../ui/Badge'
import { DataTable } from '../../ui/DataTable'
import { Tabs } from '../../ui/Tabs'
import { DeleteButton, DialogButton, EditButton, RowButtons } from './actions'
import type { FormField, FormValues } from './formValues'
import { CommandForm, Panel, SalesPage, SalesTable } from './kit'
import { useFilters, villaOptions, type Filters, type SalesAct } from './useSales'

type NumberKey = Exclude<keyof SalesSettings, 'probability'>
const RULES: Partial<Record<NumberKey, [string, string?]>> = {
  weeklyCalls: ['Calls a week for each executive'],
  stalledDays: ['Deal counts as stuck after, days'],
  dormantDays: ['Account goes dormant after, days'],
  reactivationDays: ['Win a dormant account back within, days'],
  barFloorPct: ['Lowest group rate, % of BAR', 'Below it the DOSM needs a reason.'],
  discountLimitPct: ['Discount without the DOSM, up to %'],
  depositPct: ['First deposit, %'],
  cutoffDays: ['Rooming list cut-off, days before'],
  beoDays: ['Signed BEO due, days before'],
}
const RULE_KEYS = Object.keys(RULES) as NumberKey[]
const TABS = { tiers: 'Tiers', properties: 'Properties', rooms: 'Rooms', spaces: 'Spaces', season: MASTER.map.season, segment: MASTER.map.segment, source: 'Sources', activity_type: MASTER.map.activity_type, lost_reason: MASTER.map.lost_reason, probabilities: 'Probabilities', comp_set: MASTER.map.comp_set, rules: 'Rules' } as const
type Tab = keyof typeof TABS
const VALUE: Record<MasterKind, string> = { season: 'Dates', comp_set: 'Property it competes with', segment: 'Note', source: 'Note', activity_type: 'Note', lost_reason: 'Note' }

/** S32: the lists and numbers the sales flow reads. */
export default function SalesSettingsPage() {
  const f = useFilters()
  const tab = (Object.keys(TABS) as Tab[]).find((t) => t === f.get('tab')) ?? 'tiers'
  return (
    <SalesPage>
      {(_, act) => (
        <div className="space-y-4">
          <div className="no-scrollbar overflow-x-auto">
            <Tabs label="Master data" value={tab} onChange={(t) => f.set({ tab: t === 'tiers' ? '' : t, status: '', q: '', villa: '' })} options={(Object.keys(TABS) as Tab[]).map((t) => ({ value: t, label: TABS[t] }))} />
          </div>
          {tab === 'tiers' ? <Tiers act={act} />
            : tab === 'properties' ? <Properties act={act} />
            : tab === 'rooms' ? <Rooms act={act} f={f} />
            : tab === 'spaces' ? <Spaces act={act} f={f} />
            : tab === 'probabilities' ? <Probabilities act={act} />
            : tab === 'rules' ? <Rules act={act} />
            : <MasterList act={act} f={f} kind={tab} />}
        </div>
      )}
    </SalesPage>
  )
}

const OnOff = ({ on }: { on: boolean }) => <StatusPill tone={on ? 'success' : 'neutral'}>{on ? 'Active' : 'Switched off'}</StatusPill>
const STATUS_CHIPS = (rows: readonly { active: boolean }[]) => [{ value: '', label: 'All', count: rows.length }, { value: 'on', label: 'Active', count: rows.filter((r) => r.active).length }, { value: 'off', label: 'Switched off', count: rows.filter((r) => !r.active).length }]

function SettingsForm({ act, title, fields, change, children }: { act: SalesAct; title: string; fields: readonly FormField[]; change: (v: FormValues) => Partial<SalesSettings>; children?: ReactNode }) {
  const s = act.w.settings
  return (
    <Panel title={title}>
      {children}
      {act.w.may('saveSettings') ? <CommandForm act={act} command="saveSettings" submit="Save settings" done="Settings saved" fields={fields} input={(v) => ({ ...s, ...change(v) })} /> : <p className="text-sm text-muted">The Director of Sales & Marketing changes these.</p>}
    </Panel>
  )
}

function Tiers({ act }: { act: SalesAct }) {
  const s = act.w.settings
  const rule = { A: `${count(s.tierA)} nights a year or more, or routine events`, B: `${count(s.tierB)} to ${count(s.tierA - 1)} nights`, C: `Under ${count(s.tierB)} nights` }
  return (
    <SettingsForm act={act} title="Tiers" fields={[{ name: 'tierA', label: 'Tier A from, nights a year', type: 'number', value: s.tierA }, { name: 'tierB', label: 'Tier B from, nights a year', type: 'number', value: s.tierB, hint: 'Tier C takes the rest, so the ranges never overlap.' }]} change={(v) => ({ tierA: v.num('tierA'), tierB: v.num('tierB') })}>
      <div className="mb-5">
        <DataTable label="Tiers" rows={[...TIERS]} rowKey={(t) => t} columns={[{ key: 'code', header: 'Code', cell: (t) => <span className="font-mono text-xs">{t}</span> }, { key: 'label', header: 'Label', cell: (t) => `Tier ${t}` }, { key: 'rule', header: 'Rule', cell: (t) => rule[t] }, { key: 'used', header: 'Accounts', align: 'right', cell: (t) => act.w.accounts.filter((a) => a.tier === t).length }]} />
      </div>
    </SettingsForm>
  )
}

function Probabilities({ act }: { act: SalesAct }) {
  const p = act.w.settings.probability
  return <SettingsForm act={act} title="Chance of winning at each stage, %" fields={STAGE.keys.map((k) => ({ name: k, label: STAGE.map[k], type: 'number', value: p[k] }))} change={(v) => ({ probability: Object.fromEntries(STAGE.keys.map((k) => [k, v.num(k)])) as SalesSettings['probability'] })} />
}

function Rules({ act }: { act: SalesAct }) {
  const s = act.w.settings
  return <SettingsForm act={act} title="Rules" fields={RULE_KEYS.map((k) => ({ name: k, label: RULES[k]![0], hint: RULES[k]![1], type: 'number', value: s[k] }))} change={(v) => Object.fromEntries(RULE_KEYS.map((k) => [k, v.num(k)])) as Partial<SalesSettings>} />
}

function Properties({ act: { w } }: { act: SalesAct }) {
  return (
    <Panel title="Properties" action={<Link to="/master/villas" className="text-sm font-medium text-accent-text hover:underline">Edit in Master data</Link>}>
      <DataTable
        label="Properties"
        rows={w.catalog.villas}
        rowKey={(v) => v.id}
        columns={[
          { key: 'code', header: 'Code', cell: (v) => <span className="font-mono text-xs">{v.code}</span> },
          { key: 'name', header: 'Property', cell: (v) => <span className="font-medium">{v.name}</span> },
          { key: 'units', header: 'Units', align: 'right', cell: (v) => w.catalog.units.filter((u) => u.villaId === v.id).length },
          { key: 'spaces', header: 'Function spaces', align: 'right', cell: (v) => w.spaces.filter((x) => x.villaId === v.id).length || 'None' },
          { key: 'accounts', header: 'Accounts', align: 'right', cell: (v) => w.accounts.filter((a) => a.villaId === v.id).length || 'None' },
        ]}
      />
    </Panel>
  )
}

function Rooms({ act: { w }, f }: { act: SalesAct; f: Filters }) {
  const rows = w.catalog.groups.filter((g) => !f.get('villa') || g.villaId === f.get('villa'))
  return (
    <SalesTable
      label="Room types"
      f={f}
      today={w.today}
      rows={rows}
      total={w.catalog.groups.length}
      rowKey={(g) => g.id}
      href={() => '/master/room-types'}
      selects={[{ name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') }]}
      columns={[
        { key: 'name', header: 'Room type', value: (g) => g.name, cell: (g) => g.name },
        { key: 'villa', header: 'Property', value: (g) => w.villaName(g.villaId), cell: (g) => w.villaName(g.villaId) },
        { key: 'units', header: 'Units', align: 'right', value: (g) => w.catalog.units.filter((u) => u.groupId === g.id).length, cell: (g) => w.catalog.units.filter((u) => u.groupId === g.id).length },
        { key: 'used', header: 'Contract lines', align: 'right', value: (g) => w.contracts.flatMap((c) => c.lines).filter((l) => l.roomType === g.name).length, cell: (g) => w.contracts.flatMap((c) => c.lines).filter((l) => l.roomType === g.name).length || 'None' },
      ]}
    />
  )
}

function Spaces({ act, f }: { act: SalesAct; f: Filters }) {
  const { w } = act
  const fields = (x?: (typeof w.spaces)[number]): FormField[] => [
    { name: 'name', label: 'Name', value: x?.name },
    { name: 'villaId', label: 'Property', type: 'select', options: villaOptions(w), value: x?.villaId },
    { name: 'capacity', label: 'Capacity, people', type: 'number', value: x?.capacity },
    { name: 'active', label: 'Active', type: 'switch', value: x?.active ?? true },
  ]
  const read = (id: string | null) => (v: FormValues) => ({ id, name: v.text('name'), villaId: v.text('villaId'), capacity: v.num('capacity'), active: v.on('active') })
  const base = w.spaces.filter((x) => (!f.get('villa') || x.villaId === f.get('villa')) && (!f.get('q') || x.name.toLowerCase().includes(f.get('q').toLowerCase())))
  const rows = base.filter((x) => !f.get('status') || x.active === (f.get('status') === 'on'))
  return (
    <>
      {w.may('saveSpace') && <div className="flex justify-end"><DialogButton title="Add a space" label="Add a space" size="md" variant="accent">{(close) => <CommandForm act={act} command="saveSpace" submit="Save space" done="Space saved" fields={fields()} input={read(null)} onDone={close} />}</DialogButton></div>}
      <SalesTable
        label="Function spaces"
        f={f}
        today={w.today}
        rows={rows}
        total={w.spaces.length}
        rowKey={(x) => x.id}
        href={(x) => `/sales/diary?space=${x.id}`}
        search="Space name"
        chips={STATUS_CHIPS(base)}
        selects={[{ name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') }]}
        actions={(x) => (
          <RowButtons>
            <EditButton act={act} name={x.name} spec={{ command: 'saveSpace', current: x, fields: fields(x), input: read(x.id) }} />
            <DeleteButton act={act} name={x.name} command="deleteSpace" input={{ id: x.id }} />
          </RowButtons>
        )}
        columns={[
          { key: 'name', header: 'Space', value: (x) => x.name, cell: (x) => x.name },
          { key: 'villa', header: 'Property', value: (x) => w.villaName(x.villaId), cell: (x) => w.villaName(x.villaId) },
          { key: 'capacity', header: 'Capacity', align: 'right', value: (x) => x.capacity, cell: (x) => count(x.capacity) },
          { key: 'used', header: 'Holds', align: 'right', value: (x) => w.holds.filter((h) => h.spaceId === x.id).length, cell: (x) => w.holds.filter((h) => h.spaceId === x.id).length || 'None' },
          { key: 'status', header: 'Status', value: (x) => (x.active ? 1 : 0), cell: (x) => <OnOff on={x.active} /> },
        ]}
      />
    </>
  )
}

function MasterList({ act, f, kind }: { act: SalesAct; f: Filters; kind: MasterKind }) {
  const { w } = act
  const fields = (m?: MasterItem): FormField[] => [
    { name: 'code', label: 'Code', value: m?.code },
    { name: 'label', label: 'Label', value: m?.label },
    { name: 'value', label: VALUE[kind], value: m?.value },
    { name: 'effective', label: 'Effective date', type: 'date', value: m?.effective ?? w.today },
    { name: 'active', label: 'Active', type: 'switch', value: m?.active ?? true },
  ]
  const read = (id: string | null) => (v: FormValues) => ({ id, kind, code: v.text('code'), label: v.text('label'), value: v.text('value'), effective: v.text('effective'), active: v.on('active') })
  const all = w.master.filter((m) => m.kind === kind)
  const base = all.filter((m) => !f.get('q') || `${m.code} ${m.label} ${m.value}`.toLowerCase().includes(f.get('q').toLowerCase()))
  const rows = base.filter((m) => !f.get('status') || m.active === (f.get('status') === 'on'))
  const fixed = FIXED_MASTER.includes(kind)
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{fixed ? 'The sales flow fixes this list: rename an item or switch it off.' : 'Old records keep the item they have when you switch it off.'}</p>
        {!fixed && w.may('saveMaster') && <DialogButton title={`Add to ${MASTER.map[kind].toLowerCase()}`} label="Add an item" size="md" variant="accent">{(close) => <CommandForm act={act} command="saveMaster" submit="Save item" done="Item saved" fields={fields()} input={read(null)} onDone={close} />}</DialogButton>}
      </div>
      <SalesTable
        label={MASTER.map[kind]}
        f={f}
        today={w.today}
        rows={rows}
        total={all.length}
        rowKey={(m) => m.id}
        href={() => `/sales/settings?tab=${kind}`}
        search="Code or label"
        chips={STATUS_CHIPS(base)}
        exportName={`master-${kind}`}
        part="admin"
        actions={(m) => (
          <RowButtons>
            <EditButton act={act} name={m.label} spec={{ command: 'saveMaster', current: m, fields: fields(m), input: read(m.id) }} />
            <DeleteButton act={act} name={m.label} command="deleteMaster" input={{ id: m.id }} />
          </RowButtons>
        )}
        columns={[
          { key: 'label', header: 'Label', value: (m) => m.label, cell: (m) => m.label },
          { key: 'code', header: 'Code', value: (m) => m.code, cell: (m) => <span className="font-mono text-xs">{m.code}</span> },
          { key: 'value', header: VALUE[kind], value: (m) => m.value, cell: (m) => m.value || 'None' },
          { key: 'effective', header: 'Effective', value: (m) => m.effective, cell: (m) => fullDay(m.effective), hide: 'lg' },
          { key: 'used', header: 'Used by', align: 'right', value: (m) => masterUsage(w, m), cell: (m) => (masterUsage(w, m) ? plural(masterUsage(w, m), 'record') : 'Nothing') },
          { key: 'by', header: 'Updated by', value: (m) => m.updatedBy, cell: (m) => <>{m.updatedBy}<span className="block text-xs text-muted">{fullDay(m.updatedAt.slice(0, 10))}</span></>, hide: 'xl' },
          { key: 'status', header: 'Status', value: (m) => (m.active ? 1 : 0), cell: (m) => <OnOff on={m.active} /> },
        ]}
      />
    </>
  )
}
