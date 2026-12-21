import { allowedVilla, type Action, type Module, type Permissions, type User } from '@/domain/access'
import type { UploadFile } from '@/domain/attachment'
import type { Catalog } from '@/domain/property'
import { RuleError } from '@/domain/errors'
import { mayRun, runSalesCommand, SalesInputError, type SalesCommand, type SalesCommands } from '@/domain/sales/commands'
import type { Position, SalesState, Seat } from '@/domain/sales/model'
import { flag, type Resource } from '@/domain/sales/permissions'
import { alertsOf, duplicatesOf, visibleSeats, type DuplicateProbe } from '@/domain/sales/rules'
import type { IsoDate } from '@/lib/dates'
import type { Ports } from './ports'

interface Deps {
  ports: Ports
  today: () => IsoDate
  catalog: () => Promise<Catalog>
  allow: (module: Module, action: Action) => Promise<User>
  access: () => Promise<{ user: User; permissions: Permissions; can: (module: Module, action: Action) => boolean }>
  check: (errors: Record<string, string | undefined>) => void
}

/** What the sales pages read: the records a person may see, and which commands their position runs. */
export interface SalesWorkspace extends SalesState {
  me: Seat
  today: IsoDate
  catalog: Catalog
  may: (command: SalesCommand) => boolean
  /** Whether the permission matrix lets them open or download a part of sales. */
  reads: (resource: Resource) => boolean
  exports: (resource: Resource) => boolean
  /** Why the record's state blocks a command, or null when it would go through. Tries it on a copy. */
  refusal: <C extends SalesCommand>(command: C, input: SalesCommands[C]) => string | null
  villaName: (id: string) => string
  seatName: (id: string | null) => string
  accountName: (id: string) => string
}

/** Positions that read the sales audit trail. */
export const AUDITORS: readonly Position[] = ['admin', 'dosm', 'gm']

/** Sales and marketing for the console, cut to a person's team and properties. */
export function createSalesServices({ ports, today, catalog, allow, access, check }: Deps) {
  async function workspace(): Promise<SalesWorkspace> {
    const user = await allow('sales', 'view')
    const [{ state: all, me }, cat, a] = await Promise.all([ports.sales.state(), catalog(), access()])
    const team = visibleSeats(me, all.seats, all.scopes)
    const villas = new Set(cat.villas.filter((v) => allowedVilla(user, v) && (me.villaIds.length === 0 || me.villaIds.includes(v.id))).map((v) => v.id))
    const mine = <T extends { villaId: string; ownerId: string | null }>(list: readonly T[]) => list.filter((r) => villas.has(r.villaId) && (!team || (r.ownerId !== null && team.has(r.ownerId))))
    const inScope = <T extends { villaId: string }>(list: readonly T[]) => list.filter((r) => villas.has(r.villaId))
    // A manager hands out leads nobody owns yet; an executive sees only their own.
    const accounts = inScope(all.accounts).filter((x) => !team || (x.ownerId === null ? me.position === 'sales_manager' : team.has(x.ownerId)))
    const accountIds = new Set(accounts.map((x) => x.id))
    const names = new Map(all.accounts.map((x) => [x.id, x.name]))
    const state: SalesState = {
      ...all,
      accounts,
      production: inScope(all.production).filter((p) => accountIds.has(p.accountId)),
      activities: all.activities.filter((x) => (!team || team.has(x.ownerId)) && accountIds.has(x.accountId)),
      opportunities: mine(all.opportunities),
      groups: mine(all.groups),
      spaces: inScope(all.spaces),
      contracts: mine(all.contracts),
      campaigns: all.campaigns.filter((c) => c.villaIds.some((id) => villas.has(id))),
      reviews: inScope(all.reviews),
      actionPlans: all.actionPlans.filter((p) => p.villaId === null || villas.has(p.villaId)),
      schedules: all.schedules.filter((x) => x.villaId === null || villas.has(x.villaId)),
      targets: all.targets.filter((t) => (!t.villaId || villas.has(t.villaId)) && (!team || !t.seatId || team.has(t.seatId))),
      market: inScope(all.market),
      runs: inScope(all.runs),
      mappings: inScope(all.mappings),
      templates: inScope(all.templates),
      mergeRequests: all.mergeRequests.filter((m) => accountIds.has(m.accountId) || accountIds.has(m.otherId)),
    }
    const hidden = (resource: Resource, keys: readonly (keyof SalesState)[]) => (flag(all.permits, me.position, resource, 'read') ? {} : Object.fromEntries(keys.map((k) => [k, []])))
    return {
      ...state,
      ...hidden('activities', ['activities', 'weekPlans']),
      ...hidden('pipeline', ['opportunities']),
      ...hidden('groups', ['groups', 'holds']),
      ...hidden('contracts', ['contracts']),
      ...hidden('campaigns', ['campaigns']),
      ...hidden('reviews', ['reviews']),
      // The trail is for the people who answer for the team.
      log: AUDITORS.includes(me.position) ? all.log.filter((x) => !x.villaId || villas.has(x.villaId)) : [],
      me,
      today: today(),
      catalog: cat,
      may: (command) => a.can('sales', 'edit') && mayRun(me, command, all.permits),
      reads: (resource) => flag(all.permits, me.position, resource, 'read'),
      exports: (resource) => flag(all.permits, me.position, resource, 'export'),
      refusal: (command, input) => {
        try {
          runSalesCommand(structuredClone(state), command, input, { me, today: today(), now: `${today()}T${new Date().toTimeString().slice(0, 8)}`, inScope: (id) => villas.has(id) })
          return null
        } catch (err) {
          return err instanceof RuleError ? err.message : null
        }
      },
      villaName: (id) => cat.villas.find((v) => v.id === id)?.name ?? 'Another property',
      seatName: (id) => all.seats.find((x) => x.id === id)?.name ?? 'Nobody yet',
      accountName: (id) => names.get(id) ?? '',
    }
  }

  return {
    workspace,
    /** Accounts across every team that match a new lead, by name, owner and the fields that match. */
    async duplicates(probe: DuplicateProbe, exceptId?: string) {
      await allow('sales', 'view')
      const { state } = await ports.sales.state()
      return duplicatesOf(probe, state.accounts, exceptId).map(({ account, match }) => ({
        id: account.id, code: account.code, name: account.name, villaId: account.villaId, status: account.status,
        lastActivity: state.activities.filter((x) => x.accountId === account.id && x.doneAt).map((x) => x.at.slice(0, 10)).sort().at(-1) ?? null,
         owner: state.seats.find((x) => x.id === account.ownerId)?.name ?? 'Nobody yet', match,
      }))
    },
    async run<C extends SalesCommand>(command: C, input: SalesCommands[C]) {
      await allow('sales', 'edit')
      try {
        return await ports.sales.run(command, input)
      } catch (err) {
        if (err instanceof SalesInputError) check(err.errors)
        throw err
      }
    },
    async upload(file: UploadFile) {
      await allow('sales', 'edit')
      return ports.files.upload(file)
    },
    /** What the reader does in sales; null for someone without sales. */
    async position() {
      return (await access()).can('sales', 'view') ? (await ports.sales.state()).me.position : null
    },
    /** Alerts nobody answered, for the sidebar; none for someone without sales. */
    async openAlerts() {
      if (!(await access()).can('sales', 'view')) return 0
      const w = await workspace()
      return alertsOf(w, w.today).filter((x) => !x.resolved).length
    },
  }
}
