import { Link } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import type { SalesAlert } from '@/domain/sales/rules'
import { daysBetween } from '@/lib/dates'
import { plural } from '@/lib/format'
import { Tag } from '../../ui/Badge'
import { SEVERITY, SEVERITY_TONE } from './useSales'

/** Alerts as links to the record behind each one. */
export function AlertList({ w, alerts }: { w: SalesWorkspace; alerts: readonly SalesAlert[] }) {
  if (alerts.length === 0) return <p className="text-sm text-muted">Nothing waits.</p>
  return (
    <ul className="divide-y divide-line">
      {alerts.map((a) => (
        <li key={a.key} className="flex items-start justify-between gap-3 py-3 text-sm">
          <div className="min-w-0">
            <Link to={a.to} className="font-medium hover:underline">
              {a.title}
            </Link>
            <p className="text-muted">
              {a.detail} · {a.seatId ? w.seatName(a.seatId) : 'Marketing'}, {plural(daysBetween(a.since, w.today), 'day')}
            </p>
          </div>
          <Tag tone={SEVERITY_TONE[a.severity]}>{SEVERITY[a.severity]}</Tag>
        </li>
      ))}
    </ul>
  )
}
