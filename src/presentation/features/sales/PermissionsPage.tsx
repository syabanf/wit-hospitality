import { useState } from 'react'
import type { SalesWorkspace } from '@/application/sales'
import { defaultPermit } from '@/domain/sales/commands'
import { POSITION, type Position } from '@/domain/sales/model'
import { DATA_SCOPE, hasCell, PERMIT, RESOURCE, scopeOf, type DataScope, type Permit, type Resource } from '@/domain/sales/permissions'
import { visibleSeats } from '@/domain/sales/rules'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { Switch } from '../../ui/Switch'
import { CommandForm, Panel, SalesPage } from './kit'
import { options, useFilters, type SalesAct } from './useSales'

const cellOf = (r: Resource, p: Permit) => `${r}|${p}`

/** S31: what each position may do in sales. The data layer checks the same matrix on every command. */
export default function PermissionsPage() {
  const f = useFilters()
  const position = POSITION.keys.find((p) => p === f.get('role')) ?? 'sales_executive'
  return <SalesPage>{(w, act) => <Matrix key={position} w={w} act={act} position={position} module={f.get('module')} onRole={(role) => f.set({ role })} onModule={(module) => f.set({ module })} />}</SalesPage>
}

interface MatrixProps {
  w: SalesWorkspace
  act: SalesAct
  position: Position
  module: string
  onRole: (p: string) => void
  onModule: (m: string) => void
}

function Matrix({ w, act, position, module, onRole, onModule }: MatrixProps) {
  const saved = (r: Resource, p: Permit) => w.permits[position]?.[cellOf(r, p)] ?? defaultPermit(position, r, p)
  const [cells, setCells] = useState<Record<string, boolean>>(() => Object.fromEntries(RESOURCE.keys.flatMap((r) => PERMIT.keys.filter((p) => hasCell(r, p)).map((p) => [cellOf(r, p), saved(r, p)]))))
  const [scope, setScope] = useState<DataScope>(scopeOf(w.scopes, position))
  const [preview, setPreview] = useState(false)
  const locked = !w.may('savePermits') || position === 'admin' || position === w.me.position
  const rows = RESOURCE.keys.filter((r) => !module || r === module)

  function toggle(r: Resource, p: Permit) {
    const next = { ...cells, [cellOf(r, p)]: !cells[cellOf(r, p)] }
    // Nothing works on records a person cannot read.
    if (p === 'read' && !next[cellOf(r, 'read')]) for (const x of PERMIT.keys) if (cellOf(r, x) in next) next[cellOf(r, x)] = false
    if (p !== 'read' && next[cellOf(r, p)]) next[cellOf(r, 'read')] = true
    setCells(next)
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select tone="card" aria-label="Role" value={position} options={options(POSITION.map)} onChange={(e) => onRole(e.target.value)} />
        <Select tone="card" aria-label="Module" value={module} options={options(RESOURCE.map, 'All modules')} onChange={(e) => onModule(e.target.value)} />
        <Button variant="card" className="ml-auto" aria-expanded={preview} onClick={() => setPreview(!preview)}>Preview access</Button>
      </div>
      {preview && <Preview w={w} position={position} scope={scope} cells={cells} />}
      <Card className="overflow-x-auto p-0!">
        <table className="w-full min-w-[44rem] text-sm" aria-label={`Permissions of ${POSITION.map[position]}`}>
          <thead>
            <tr className="border-b border-line text-muted">
              <th scope="col" className="px-5 py-3 text-left font-medium">Module</th>
              {PERMIT.keys.map((p) => <th key={p} scope="col" className="px-3 py-3 text-center font-medium">{PERMIT.map[p]}</th>)}
              <th scope="col" className="px-5 py-3 text-left font-medium">Scope</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r}>
                <th scope="row" className="px-5 py-3 text-left font-medium">{RESOURCE.map[r]}</th>
                {PERMIT.keys.map((p) => (
                  <td key={p} className="px-3 py-3 text-center">
                    {hasCell(r, p) ? <Switch label={`${PERMIT.map[p]} ${RESOURCE.map[r].toLowerCase()}`} checked={cells[cellOf(r, p)]!} disabled={locked} onChange={() => toggle(r, p)} /> : <span className="text-subtle">None</span>}
                  </td>
                ))}
                <td className="px-5 py-3 text-muted">{cells[cellOf(r, 'read')] ? DATA_SCOPE.map[scope] : 'None'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {locked ? (
        <p className="text-sm text-muted">{position === 'admin' ? 'A sales administrator keeps every permission.' : position === w.me.position ? 'Nobody changes their own permissions.' : 'The Director of Sales & Marketing or an administrator changes these.'}</p>
      ) : (
        <Panel title="Save permissions">
          <div className="mb-4 max-w-sm">
            <p className="mb-1.5 text-sm font-medium">Data scope</p>
            <Select aria-label="Data scope" className="w-full" value={scope} options={options(DATA_SCOPE.map)} onChange={(e) => setScope(e.target.value as DataScope)} />
          </div>
          <CommandForm act={act} command="savePermits" submit="Save permissions" done="Permissions saved" fields={[{ name: 'reason', label: 'Reason', wide: true, hint: 'The audit trail keeps it.' }]} input={(v) => ({ position, cells, scope, reason: v.text('reason') })} />
        </Panel>
      )}
    </div>
  )
}

/** Counts what someone in the position would find, before anything is saved. */
function Preview({ w, position, scope, cells }: { w: SalesWorkspace; position: Position; scope: DataScope; cells: Record<string, boolean> }) {
  const seat = w.seats.find((s) => s.position === position && s.active)
  const team = seat ? visibleSeats(seat, w.seats, { [position]: scope }) : null
  const mine = (list: readonly { ownerId: string | null }[]) => (team ? list.filter((r) => r.ownerId !== null && team.has(r.ownerId)).length : list.length)
  const parts: [Resource, number][] = [['accounts', mine(w.accounts)], ['activities', mine(w.activities)], ['pipeline', mine(w.opportunities)], ['groups', mine(w.groups)], ['contracts', mine(w.contracts)], ['campaigns', w.campaigns.length], ['reviews', w.reviews.length]]
  return (
    <Panel title={`What ${seat?.name ?? `a ${POSITION.map[position]}`} would see`}>
      <ul className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        {parts.map(([r, n]) => (
          <li key={r} className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{RESOURCE.map[r]}</span>
            {cells[cellOf(r, 'read')] ? <span className="text-muted tabular">{n} records</span> : <Tag tone="neutral">Hidden</Tag>}
            {PERMIT.keys.filter((p) => p !== 'read' && cells[cellOf(r, p)]).map((p) => <Tag key={p} tone="info">{PERMIT.map[p]}</Tag>)}
          </li>
        ))}
      </ul>
    </Panel>
  )
}
