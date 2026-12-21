import { Link, useSearchParams } from 'react-router'
import { Plus } from 'lucide-react'
import { isClosedLost, LOST_STATUS_LABEL, LOST_STATUSES, RETURN_METHOD_LABEL, type LostStatus } from '@/domain/lostFound'
import { shortDay } from '@/lib/dates'
import { useAccess } from '../../hooks/useAccess'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { useSubPage } from '../../hooks/useSubPage'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { PageBar } from '../../ui/PageBar'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { TableToolbar } from '../../ui/TableToolbar'
import { AttachmentList } from '../shared/Attachments'
import { LOST_TONE } from './lostTone'
import { LostItemForm } from './LostItemForm'

/** Lost and found across the villas: what was found, where it sits, and how it went back or left. */
export default function LostFoundPage() {
  const { lostFound } = useServices()
  const { can } = useAccess()
  const data = useResource('lostFound.list', () => lostFound.list())
  const [params, setParams] = useSearchParams()
  const { sub, back } = useSubPage('/lost-found')
  const chip = (params.get('status') ?? 'open') as LostStatus | 'open' | 'all'
  const query = params.get('q') ?? ''
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  if (data.status === 'error' && !data.data) return <ErrorState error={data.error} onRetry={data.reload} />
  if (!data.data) return <CardSkeleton lines={8} />
  const { items, settings, catalog, stays, today } = data.data
  const q = query.trim().toLowerCase()
  const rows = items.filter((i) => (chip === 'all' || (chip === 'open' ? !isClosedLost(i.status) : i.status === chip)) && (!q || [i.id, i.number, i.description, i.where, i.villaName, i.guestName ?? ''].some((v) => v.toLowerCase().includes(q))))
  const chips = [
    { value: 'open' as const, label: 'Open', count: items.filter((i) => !isClosedLost(i.status)).length },
    ...LOST_STATUSES.map((s) => ({ value: s, label: LOST_STATUS_LABEL[s], count: items.filter((i) => i.status === s).length })),
    { value: 'all' as const, label: 'All', count: items.length },
  ]

  if (sub === 'new' && can('guest', 'create'))
    return (
      <>
        <PageBar fallback="/lost-found" label="Lost and found" />
        <Card as="div" aria-label="Log a find">
          <LostItemForm
            catalog={catalog}
            stays={stays}
            today={today}
            onCancel={back}
            onDone={() => {
              back()
              data.reload()
            }}
          />
        </Card>
      </>
    )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">Items found in the villas. Unclaimed items are held {settings.holdDays} days before they may be disposed of or donated; change it in Settings.</p>
        {can('guest', 'create') && (
          <Link to="/lost-found/new" className={buttonStyles({ variant: 'accent' })}>
            <Plus aria-hidden className="size-4" /> Log a find
          </Link>
        )}
      </div>
      <Card className="p-0">
        <TableToolbar
          chips={chips}
          chip={chip}
          onChip={(v) => update('status', v === 'open' ? '' : v)}
          summary={`${rows.length} of ${items.length} items`}
          search={<Input className="h-10" placeholder="Item, place, villa or guest" aria-label="Search lost and found" value={query} onChange={(e) => update('q', e.target.value)} />}
          active={!!query || chip !== 'open'}
          onClear={() => setParams(new URLSearchParams(), { replace: true })}
        />
        {rows.length === 0 ? (
          <div className="p-4">
            <EmptyState title="Nothing here">No item matches these filters.</EmptyState>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((i) => (
              <li key={i.id} className="px-4 py-4 text-sm">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      <span className="mr-2 font-mono text-xs text-muted">{i.number}</span>
                      <Link to={`/lost-found/${i.id}`} className="hover:underline">{i.description}</Link>
                    </p>
                    <p className="text-xs text-muted">
                      {shortDay(i.foundOn)} · {i.villaName}
                      {i.unitCode && `, ${i.unitCode}`} · {i.where} · found by {i.foundBy}
                      {i.storage && ` · stored at ${i.storage}`}
                    </p>
                    {i.guestName && (
                      <p className="text-xs text-muted">
                        Likely{' '}
                        <Link to={`/guests/${i.guestId}`} className="text-accent-text hover:underline">
                          {i.guestName}
                        </Link>
                        {i.bookingCode && (
                          <>
                            ,{' '}
                            <Link to={`/bookings/${i.bookingId}`} className="hover:underline">
                              {i.bookingCode}
                            </Link>
                          </>
                        )}
                      </p>
                    )}
                    {i.returned && (
                      <p className="text-xs text-muted">
                        {RETURN_METHOD_LABEL[i.returned.method]} by {i.returned.to}
                        {i.returned.method === 'courier' && ` · ${i.returned.courier} ${i.returned.tracking}`}
                      </p>
                    )}
                    {!isClosedLost(i.status) && <p className={i.holdOver ? 'text-xs font-medium text-warning' : 'text-xs text-muted'}>{i.holdOver ? 'Holding period over: dispose of or donate it' : `Held until ${shortDay(i.holdUntil)}`}</p>}
                  </div>
                  <Tag tone={LOST_TONE[i.status]}>{LOST_STATUS_LABEL[i.status]}</Tag>
                </div>
                {i.photos.length > 0 && (
                  <div className="mt-2">
                    <AttachmentList files={i.photos} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
