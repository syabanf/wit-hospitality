import { Plus } from 'lucide-react'
import { POSITION } from '@/domain/sales/model'
import { fullDay } from '@/lib/dates'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { StatTile } from '../../ui/StatTile'
import { DeleteButton, EditLink, RowButtons } from './actions'
import { Panel, SalesPage, SalesTable } from './kit'
import { SeatForm } from './SeatForm'
import { options, SEAT_STATE, SEAT_TONE, seatState, useFilters, villaOptions } from './useSales'

const STATES = ['active', 'disabled', 'locked'] as const

/** S30: who sits where in sales, whom they report to, and who holds which accounts. */
export default function TeamPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const owned = (id: string) => w.accounts.filter((a) => a.ownerId === id && a.status !== 'closed').length
        const villas = (ids: readonly string[]) => ids.map(w.villaName).join(', ') || 'Every property of the login'
        const base = w.seats.filter((s) => (!f.get('position') || s.position === f.get('position')) && (!f.get('villa') || s.villaIds.length === 0 || s.villaIds.includes(f.get('villa'))) && (!f.get('q') || `${s.name} ${s.email}`.toLowerCase().includes(f.get('q').toLowerCase())))
        const status = f.get('status')
        const rows = base.filter((s) => !status || seatState(s) === status)
        const adding = f.get('new') === '1' && w.may('saveSeat')
        return (
          <div className="space-y-4">
            {w.may('saveSeat') && (
              <div className="flex justify-end">
                <Button variant="accent" aria-expanded={adding} onClick={() => f.set({ new: adding ? '' : '1' })}><Plus aria-hidden className="size-4" /> User</Button>
              </div>
            )}
            {adding && <Panel title="Add a person"><SeatForm w={w} act={act} owned={0} onDone={() => f.set({ new: '' })} /></Panel>}
            <div className="grid grid-cols-3 gap-3">
              {STATES.map((s) => <StatTile key={s} label={SEAT_STATE[s]} value={base.filter((x) => seatState(x) === s).length} active={status === s} onClick={() => f.set({ status: status === s ? '' : s })} />)}
            </div>
            <SalesTable
              label="Sales team"
              f={f}
              today={w.today}
              rows={rows}
              total={w.seats.length}
              rowKey={(s) => s.id}
              href={(s) => `/sales/team/${s.id}`}
              search="Name or email"
              exportName="sales-team"
              part="admin"
              selects={[{ name: 'position', label: 'Role', options: options(POSITION.map, 'All roles') }, { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') }]}
              actions={(s) => w.may('saveSeat') && (
                <RowButtons>
                  <EditLink to={`/sales/team/${s.id}`} />
                  <DeleteButton act={act} name={s.name} command="deleteSeat" input={{ id: s.id }} effect="Their targets go too. The console login stays." />
                </RowButtons>
              )}
              columns={[
                { key: 'name', header: 'User', value: (s) => s.name, cell: (s) => <>{s.name}<span className="block text-xs font-normal text-muted">{s.email}</span></> },
                { key: 'position', header: 'Role', value: (s) => POSITION.map[s.position], cell: (s) => POSITION.map[s.position] },
                { key: 'villas', header: 'Allowed properties', value: (s) => villas(s.villaIds), cell: (s) => villas(s.villaIds), hide: 'xl' },
                { key: 'manager', header: 'Manager', value: (s) => s.managerId && w.seatName(s.managerId), cell: (s) => (s.managerId ? w.seatName(s.managerId) : 'Nobody') },
                { key: 'accounts', header: 'Owned accounts', align: 'right', value: (s) => owned(s.id), cell: (s) => owned(s.id) || 'None' },
                { key: 'login', header: 'Last sign-in', value: (s) => s.lastSeenOn, cell: (s) => (s.lastSeenOn ? fullDay(s.lastSeenOn) : 'Never'), hide: 'lg' },
                { key: 'status', header: 'Status', value: (s) => seatState(s), cell: (s) => <StatusPill tone={SEAT_TONE[seatState(s)]}>{SEAT_STATE[seatState(s)]}</StatusPill> },
              ]}
            />
          </div>
        )
      }}
    </SalesPage>
  )
}
