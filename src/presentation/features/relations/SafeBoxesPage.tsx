import { Link, useSearchParams } from 'react-router'
import { Plus } from 'lucide-react'
import { BOX_ENTRY_LABEL, SAFE_BOX_SIZE_LABEL, SAFE_BOX_STATUS_LABEL } from '@/domain/relations'
import { useAccess } from '../../hooks/useAccess'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { TableToolbar } from '../../ui/TableToolbar'
import { BOX_TONE, when } from './shared'

/** Safe deposit boxes per property: which are free, who holds a key, and every time a guest opened theirs. */
export default function SafeBoxesPage() {
  const { safeBoxes } = useServices()
  const { can } = useAccess()
  const data = useResource('safeBoxes.list', () => safeBoxes.list())
  const [params, setParams] = useSearchParams()
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  if (data.status === 'error' && !data.data) return <ErrorState error={data.error} onRetry={data.reload} />
  if (!data.data) return <CardSkeleton lines={8} />
  const { boxes, rentals, catalog } = data.data
  const villas = catalog.villas.filter((v) => boxes.some((b) => b.villaId === v.id))
  const villaId = params.get('villa') ?? villas[0]?.id ?? catalog.villas[0]?.id ?? ''
  const here = boxes.filter((b) => b.villaId === villaId)
  const logChip = (params.get('log') ?? 'open') as 'open' | 'closed' | 'all'
  const villaRentals = rentals.filter((r) => r.villaId === villaId)
  const log = villaRentals.filter((r) => logChip === 'all' || r.status === logChip)
  const edit = can('guest', 'edit')
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Select aria-label="Property" value={villaId} onChange={(e) => setParams(new URLSearchParams({ villa: e.target.value }), { replace: true })} options={catalog.villas.map((v) => ({ value: v.id, label: v.name }))} />
          <p className="text-sm text-muted">
            {here.filter((b) => b.status === 'free').length} free · {here.filter((b) => b.status === 'in_use').length} in use · {here.filter((b) => b.status === 'out_of_order').length} out of order
          </p>
        </div>
        {edit && (
          <Link to={`/safe-boxes/new?villa=${villaId}`} className={buttonStyles({ variant: 'card' })}>
            <Plus aria-hidden className="size-4" /> Add a box
          </Link>
        )}
      </div>
      <Card aria-labelledby="sb-boxes">
        <CardHeader id="sb-boxes" title="Boxes" />
        {here.length === 0 ? (
          <EmptyState title="No boxes here">Add the property's safe deposit boxes to open them for guests.</EmptyState>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {here.map((b) => (
              <li key={b.id}>
                <Link to={`/safe-boxes/${b.id}`} className="block rounded-panel border border-line p-3 text-sm transition-colors hover:bg-raised">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-lg font-semibold">Box {b.number}</span>
                    <Tag tone={BOX_TONE[b.status]}>{SAFE_BOX_STATUS_LABEL[b.status]}</Tag>
                  </span>
                  <span className="block text-xs text-muted">{SAFE_BOX_SIZE_LABEL[b.size]}</span>
                  <span className="mt-1 block truncate text-xs">{b.rental ? `${b.rental.guestName} · ${b.rental.bookingCode}` : b.note || ' '}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-0" aria-label="Box log">
        <TableToolbar
          chips={[
            { value: 'open' as const, label: 'Open', count: villaRentals.filter((r) => r.status === 'open').length },
            { value: 'closed' as const, label: 'Closed', count: villaRentals.filter((r) => r.status === 'closed').length },
            { value: 'all' as const, label: 'All', count: villaRentals.length },
          ]}
          chip={logChip}
          onChip={(v) => update('log', v === 'open' ? '' : v)}
          summary={`${log.length} of ${villaRentals.length} rentals`}
        />
        {log.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No rentals">No box is {logChip === 'all' ? 'on record' : logChip} at this property.</EmptyState>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {log.map((r) => (
              <li key={r.id} className="px-4 py-3 text-sm">
                <p className="font-medium">
                  <span className="mr-2 font-mono text-xs text-muted">{r.number}</span>
                  <Link to={`/safe-boxes/${r.boxId}`} className="hover:underline">Box {r.boxNumber}</Link> ·{' '}
                  <Link to={`/bookings/${r.bookingId}`} className="text-accent-text hover:underline">
                    {r.guestName}, {r.bookingCode}
                  </Link>
                </p>
                <p className="text-xs text-muted">{r.log.map((e) => `${BOX_ENTRY_LABEL[e.kind]} ${when(e.at)} by ${e.by}`).join(' · ')}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
