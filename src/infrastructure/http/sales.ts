import type { Clock, Ports, SalesPort } from '@/application/ports'
import { DEFAULT_PERMISSIONS, ROLES, type Action, type Module, type Permissions } from '@/domain/access'
import type { SalesState } from '@/domain/sales/model'
import { seedSales } from '../mock/data/sales'
import { createSalesAdapter } from '../salesAdapter'

/** The number goes up when the stored shape changes, so an older copy is not read. */
const KEY = 'wit-sales-state-4'

/**
 * The Go API has no sales endpoints yet, so the console keeps sales in this browser: the demo
 * records on the first visit, then whatever people change. Nothing reaches the server or its audit trail.
 */
export function createBrowserSales(ports: Pick<Ports, 'access' | 'property'>, clock: Clock): SalesPort {
  let memory: SalesState | null = null
  const read = () => {
    if (memory) return memory
    const raw = localStorage.getItem(KEY)
    memory = raw ? (JSON.parse(raw) as SalesState) : seedSales(clock.today())
    return memory
  }
  return createSalesAdapter({
    read,
    write: (s) => {
      memory = s
      try {
        localStorage.setItem(KEY, JSON.stringify(s))
      } catch {
        // Storage full or blocked: sales keeps running in memory.
      }
    },
    later: async (value) => value(),
    today: () => clock.today(),
    now: () => `${clock.today()}T${new Date().toTimeString().slice(0, 8)}`,
    world: async () => {
      const [user, permissions, villas] = await Promise.all([ports.access.session(), ports.access.permissions(), ports.property.villas()])
      if (!user) throw new Error('Sign in to continue.')
      return { user, permissions, villas }
    },
    log: () => {},
  })
}

/** The API's matrix without a sales column takes the console's defaults for it. */
export const withSales = (p: Permissions): Permissions => Object.fromEntries(ROLES.map((r) => [r, { ...DEFAULT_PERMISSIONS[r], ...p[r], sales: p[r]?.sales ?? DEFAULT_PERMISSIONS[r].sales }])) as Permissions
/** The API refuses modules it does not know. */
export const withoutSales = ({ sales: _sales, ...rest }: Record<Module, readonly Action[]>) => rest
