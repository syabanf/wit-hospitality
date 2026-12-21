import type { SalesWorkspace } from '@/application/sales'
import { POSITION, type Position, type Seat } from '@/domain/sales/model'
import { useAccess } from '../../hooks/useAccess'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import type { FormField } from './formValues'
import { CommandForm } from './kit'
import { personOptions } from './recordFields'
import { options, SEAT_STATE, seatState, villaOptions, type SalesAct } from './useSales'

/** Adds or changes a person in the team; when they stop, their accounts and open deals go to someone else. */
export function SeatForm({ w, act, seat, owned, onDone }: { w: SalesWorkspace; act: SalesAct; seat?: Seat; owned: number; onDone?: () => void }) {
  const { access } = useServices()
  const { can } = useAccess()
  const sees = can('access', 'view')
  const users = useResource('sales.logins', async () => (sees ? (await access.users()).users : []))
  if (!users.data) return <p className="text-sm text-muted">Loading the console logins.</p>
  const others = personOptions(w).filter((o) => o.value !== seat?.id)
  const fields: FormField[] = [
    { name: 'name', label: 'Name', value: seat?.name },
    { name: 'email', label: 'Email', type: 'email', value: seat?.email },
    { name: 'position', label: 'Role', type: 'select', options: options(POSITION.map), value: seat?.position ?? 'sales_executive' },
    { name: 'managerId', label: 'Reports to', type: 'select', options: [{ value: '', label: 'Nobody' }, ...others], value: seat?.managerId, hint: 'Late alerts go to this person.' },
    { name: 'villaIds', label: 'Allowed properties', type: 'checks', options: villaOptions(w), values: seat?.villaIds, hint: 'Tick none for every property their login opens.' },
    ...(sees ? [{ name: 'userId', label: 'Console login', type: 'select' as const, options: [{ value: '', label: 'None' }, ...users.data.map((u) => ({ value: u.id, label: `${u.name} (${u.email})` }))], value: seat?.userId, hint: 'Create logins under Setup, Users.' }] : []),
    { name: 'status', label: 'Status', type: 'select', options: options(SEAT_STATE), value: seat ? seatState(seat) : 'active', hint: 'Disabled and locked people cannot open sales.' },
    ...(owned > 0
      ? [
          { name: 'handOverTo', label: `New owner of ${owned} accounts`, type: 'select' as const, options: [{ value: '', label: 'Pick when you disable them' }, ...others], hint: 'Open deals move with them.' },
          { name: 'reason', label: 'Transfer reason', hint: 'Needed when the accounts move.' },
        ]
      : []),
  ]
  return (
    <CommandForm
      act={act}
      command="saveSeat"
      submit="Save user"
      done="Team saved"
      fields={fields}
      onDone={onDone}
      input={(v) => ({
        id: seat?.id ?? null, name: v.text('name'), email: v.text('email'), position: v.pick<Position>('position'), managerId: v.text('managerId') || null, villaIds: v.all('villaIds'),
        userId: sees ? v.text('userId') || null : (seat?.userId ?? null), active: v.text('status') !== 'disabled', locked: v.text('status') === 'locked', handOverTo: v.text('handOverTo') || null, reason: v.text('reason'),
      })}
    />
  )
}
