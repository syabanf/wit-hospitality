import type { SalesPort } from '@/application/ports'
import { can, ROLE_LABEL, type AuditAction, type Permissions, type Role, type User } from '@/domain/access'
import { allowedVilla } from '@/domain/access'
import { RuleError } from '@/domain/errors'
import { runSalesCommand, type CommandResult, type SalesCommand } from '@/domain/sales/commands'
import type { Position, SalesLogEntry, SalesState, Seat } from '@/domain/sales/model'
import { runDailyCheck } from '@/domain/sales/rules'
import type { IsoDate } from '@/lib/dates'

/** The position a login works in while the sales team page gives it no seat. */
const ROLE_POSITION: Partial<Record<Role, Position>> = { admin: 'admin', owner: 'owner', management: 'gm', finance: 'finance', reservation: 'reservation', manager: 'banquet', sales: 'sales_executive' }

const STATUS_COMMAND = /^(approve|decide|return|win|lose|hold|confirm|activate|cancel|close|submit|start|end|actualize|resolve|complete|finish|qualify|reopen|sync|retry|acknowledge|escalate|run)/
const actionOf = (c: SalesCommand): AuditAction => (/^(delete|remove)/.test(c) ? 'delete' : /^(approve|decide)/.test(c) ? 'approve' : /^return/.test(c) ? 'reject' : STATUS_COMMAND.test(c) ? 'status' : /^(create|add|plan|import|handOff)/.test(c) ? 'create' : 'update')

const reasonOf = (input: object) => (['reason', 'note', 'justification'] as const).map((k) => (input as Record<string, unknown>)[k]).find((v): v is string => typeof v === 'string' && v.trim() !== '')?.trim() ?? ''

type Loose = Record<string, unknown>
const recordOf = (s: SalesState, id: string) => (Object.values(s).filter(Array.isArray).flat() as Loose[]).find((r) => r.id === id) ?? null
const villaOf = (r: Loose | null) => (typeof r?.villaId === 'string' ? r.villaId : null)
const shown = (v: unknown) => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v).slice(0, 160) : String(v))
/** The fields a command changed. The record's own history stays out: it repeats this entry. */
function diff(before: Loose | null, after: Loose | null) {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter((k) => k !== 'id' && k !== 'history')
  return keys.map((field) => ({ field, before: shown(before?.[field]), after: shown(after?.[field]) })).filter((c) => c.before !== c.after)
}

interface Context {
  /** The sales tables, read fresh and written back whole. */
  read: () => SalesState
  write: (s: SalesState) => void
  later: <T>(value: () => T) => Promise<T>
  today: () => IsoDate
  now: () => string
  /** Who is signed in, what their role may do and the properties there are. */
  world: () => Promise<{ user: User; permissions: Permissions; villas: readonly { id: string; locationId: string }[] }>
  log: (action: AuditAction, entity: string, entityId: string, summary: string) => void
}

/** Sales and marketing on a browser store: the demo keeps it beside its other tables, the API console in its own key. */
export function createSalesAdapter({ read, write, later, today, now, world, log }: Context): SalesPort {
  const seatOf = (s: SalesState, user: User): Seat => {
    const seat = s.seats.find((x) => x.userId === user.id && x.active)
    if (seat?.locked) throw new RuleError('LOCKED', 'Your sales access is locked. Ask a sales administrator to unlock it.')
    if (seat) return seat
    const position = ROLE_POSITION[user.role]
    if (!position) throw new RuleError('FORBIDDEN', `${ROLE_LABEL[user.role]} has no place in the sales team.`)
    return { id: `seat-${user.id}`, userId: user.id, name: user.name, position, managerId: null, active: true, email: user.email, villaIds: [], locked: false, lastSeenOn: null }
  }

  async function open(action: 'view' | 'edit') {
    const w = await world()
    if (!can(w.permissions, w.user.role, 'sales', action)) throw new RuleError('FORBIDDEN', `${ROLE_LABEL[w.user.role]} cannot ${action} sales.`)
    return w
  }

  return {
    async state() {
      const w = await open('view')
      return later(() => {
        const s = structuredClone(read())
        const me = seatOf(s, w.user)
        const first = s.seats.some((x) => x.id === me.id) && me.lastSeenOn !== today()
        me.lastSeenOn = today()
        if (s.checkedOn !== today()) runDailyCheck(s, today())
        else if (!first) return { state: s, me }
        write(structuredClone(s))
        return { state: s, me }
      })
    },
    async run(command, input) {
      const w = await open('edit')
      return later(() => {
        // The command works on a copy, so a refusal halfway leaves nothing behind.
        const s = structuredClone(read())
        const me = seatOf(s, w.user)
        const inScope = (id: string) => (me.villaIds.length === 0 || me.villaIds.includes(id)) && w.villas.some((v) => v.id === id && allowedVilla(w.user, v))
        const entry = (e: Pick<SalesLogEntry, 'entity' | 'code' | 'villaId' | 'outcome' | 'summary' | 'changes'>): SalesLogEntry => ({ ...e, id: `log-${s.log.length + 1}`, at: now(), by: me.name, position: me.position, action: command === 'logExport' ? 'export' : (actionOf(command) as SalesLogEntry['action']), reason: reasonOf(input) })
        let result: CommandResult
        try {
          result = runSalesCommand(s, command, input, { me, today: today(), now: now(), inScope })
        } catch (err) {
          if (err instanceof RuleError) {
            const kept = structuredClone(read())
            kept.log.push(entry({ entity: 'sales', code: command, villaId: null, outcome: 'refused', summary: err.message, changes: [] }))
            write(kept)
          }
          throw err
        }
        const [before, after] = [recordOf(read(), result.id), recordOf(s, result.id)]
        s.log.push(entry({ entity: result.entity, code: result.code, villaId: villaOf(after ?? before), outcome: 'success', summary: result.summary, changes: diff(before, after) }))
        write(s)
        log(actionOf(command), result.entity, result.code, result.summary)
        return result
      })
    },
  }
}
