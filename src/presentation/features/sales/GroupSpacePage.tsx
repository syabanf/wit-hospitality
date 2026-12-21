import { Link } from 'react-router'
import { GROUP_STATUS } from '@/domain/sales/model'
import { isLiveGroup, pickedUp, roomsHeld } from '@/domain/sales/rules'
import { addDays, eachDay, fullDay } from '@/lib/dates'
import { count } from '@/lib/format'
import { DataTable } from '../../ui/DataTable'
import { EmptyState } from '../../ui/States'
import { when } from '../relations/shared'
import { RowButtons } from './actions'
import { GroupShell, type GroupProps } from './GroupShell'
import { EditHold } from './holds'
import { CommandButton, CommandForm, Panel } from './kit'

/** S14: the function spaces and rooms set aside for one group. */
export default function GroupSpacePage() {
  return <GroupShell part="space">{(p) => <Space {...p} />}</GroupShell>
}

function Space({ w, act, g }: GroupProps) {
  const holds = w.holds.filter((h) => h.groupId === g.id)
  const spaces = w.spaces.filter((s) => s.villaId === g.villaId && s.active)
  const open = isLiveGroup(g) && g.status !== 'actualized'
  const held = roomsHeld(g)
  const nights = g.rooms > 0 ? eachDay(g.start.slice(0, 10), addDays(g.end.slice(0, 10), -1)) : []
  const block = nights.flatMap((day) => {
    const on = g.rooming.filter((r) => r.from <= day && day < r.to)
    const types = [...new Set(on.map((r) => r.roomType))]
    return (types.length ? types : ['Not named yet']).map((type) => ({ day, type, named: on.filter((r) => r.roomType === type).reduce((n, r) => n + r.rooms, 0), left: held - on.reduce((n, r) => n + r.rooms, 0) }))
  })
  return (
    <div className="space-y-4">
      <Panel title="Function spaces" action={<Link to="/sales/diary" className="text-sm font-medium text-accent-text hover:underline">Function diary</Link>}>
        {holds.length === 0 ? <p className="text-sm text-muted">This group holds no space.</p> : (
          <DataTable
            label="Function spaces"
            rows={holds}
            rowKey={(h) => h.id}
            columns={[
              { key: 'space', header: 'Space', cell: (h) => <span className="font-medium">{w.spaces.find((s) => s.id === h.spaceId)?.name}</span> },
              { key: 'start', header: 'From', cell: (h) => when(h.start) },
              { key: 'end', header: 'Until', cell: (h) => when(h.end) },
              { key: 'pax', header: 'People', align: 'right', cell: (h) => count(h.pax) },
              { key: 'status', header: 'Hold', cell: () => GROUP_STATUS.map[g.status] },
              { key: 'x', header: '', align: 'right', cell: (h) => open && <RowButtons><EditHold act={act} hold={h} /><CommandButton act={act} command="releaseSpace" id={h.id} input={{ id: h.id }} size="sm" done="Space released">Release</CommandButton></RowButtons> },
            ]}
          />
        )}
      </Panel>
      {open && w.may('holdSpace') && (
        <Panel title="Hold a space">
          {spaces.length === 0 ? (
            <p className="text-sm text-muted">This property has no function space. Add one in Sales settings.</p>
          ) : (
            <CommandForm
              act={act}
              command="holdSpace"
              submit="Hold"
              done="Space held"
              fields={[
                { name: 'spaceId', label: 'Space', type: 'select', options: spaces.map((s) => ({ value: s.id, label: `${s.name}, up to ${s.capacity}` })) },
                { name: 'pax', label: 'People', type: 'number', value: g.pax },
                { name: 'start', label: 'From', type: 'datetime-local', value: g.start },
                { name: 'end', label: 'Until', type: 'datetime-local', value: g.end },
              ]}
              input={(v) => ({ groupId: g.id, spaceId: v.text('spaceId'), pax: v.num('pax'), start: v.text('start'), end: v.text('end') })}
            />
          )}
        </Panel>
      )}
      {g.rooms === 0 ? <EmptyState title="No room block">This event takes no rooms.</EmptyState> : (
        <Panel title="Room block">
          <p className="mb-4 text-sm">{held} rooms held a night, {pickedUp(g)} named, {g.released} released. Cut-off {fullDay(g.cutoff)}.</p>
          <DataTable
            label="Room block"
            rows={block}
            rowKey={(b) => b.day + b.type}
            columns={[
              { key: 'day', header: 'Date', cell: (b) => fullDay(b.day) },
              { key: 'type', header: 'Room type', cell: (b) => b.type },
              { key: 'held', header: 'Held', align: 'right', cell: () => held },
              { key: 'named', header: 'Picked up', align: 'right', cell: (b) => b.named },
              { key: 'left', header: 'Remaining', align: 'right', cell: (b) => Math.max(0, b.left) },
            ]}
          />
        </Panel>
      )}
    </div>
  )
}
