import { Link, useSearchParams } from 'react-router'
import { Plus, QrCode } from 'lucide-react'
import { hoursLabel, leadLabel, MENU_CATEGORIES, MENU_CATEGORY_LABEL, PARTNER_KIND_LABEL, PRICE_UNIT_LABEL, type MenuCategory } from '@/domain/serviceOrder'
import { money } from '@/lib/format'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill, Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { EditIcon } from '../../ui/EditIcon'
import { Input, Select } from '../../ui/Field'
import { ListTable } from '../../ui/ListTable'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { TableToolbar } from '../../ui/TableToolbar'

/** The room service menu per villa: prices, hours, notice, and who delivers each item at what cost. */
export default function CatalogPage() {
  const { orders } = useServices()
  const data = useResource('orders.menu', () => orders.menu())
  const [params, setParams] = useSearchParams()
  const villaId = params.get('villa') ?? ''
  const category = (MENU_CATEGORIES.find((c) => c === params.get('category')) ?? '') as MenuCategory | ''
  const query = params.get('q') ?? ''

  const update = (key: 'villa' | 'category' | 'q', value: string) => {
    const search = new URLSearchParams(params)
    if (value) search.set(key, value)
    else search.delete(key)
    setParams(search, { replace: true })
  }

  if (data.status === 'error' && !data.data) return <ErrorState error={data.error} onRetry={data.reload} />
  if (!data.data) return <CardSkeleton lines={8} />
  const d = data.data
  const q = query.trim().toLowerCase()
  const rows = d.items.filter((i) => (!villaId || i.villaId === villaId) && (!category || i.category === category) && (!q || `${i.name} ${i.description} ${i.partner?.name ?? ''}`.toLowerCase().includes(q)))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">What guests can order in each villa. Prices print on the guest’s menu page; partner costs stay inside and show the margin.</p>
        <div className="flex flex-wrap gap-2">
          <Link to="/services/qr" className={buttonStyles({ variant: 'card' })}>
            <QrCode aria-hidden className="size-4" /> Room QR cards
          </Link>
          {d.canEdit && (
            <Link to={`/services/catalog/new${villaId && `?villa=${villaId}`}`} className={buttonStyles({ variant: 'accent' })}>
              <Plus aria-hidden className="size-4" /> New item
            </Link>
          )}
        </div>
      </div>
      <Card className="p-0">
        <TableToolbar
          chips={[{ value: '', label: 'All', count: d.items.length }, ...MENU_CATEGORIES.map((c) => ({ value: c, label: MENU_CATEGORY_LABEL[c], count: d.items.filter((i) => i.category === c).length }))]}
          chip={category}
          onChip={(c) => update('category', c)}
          summary={`${rows.length} of ${d.items.length} items`}
          search={<Input className="h-10" placeholder="Item, description or partner" aria-label="Search the menu" value={query} onChange={(e) => update('q', e.target.value)} />}
          filters={<Select aria-label="Villa" value={villaId} options={[{ value: '', label: 'All villas' }, ...d.catalog.villas.map((v) => ({ value: v.id, label: v.name }))]} onChange={(e) => update('villa', e.target.value)} />}
          active={!!villaId || !!category || !!query}
          onClear={() => setParams({}, { replace: true })}
        />
        <ListTable
          label="Menu items"
          rows={rows}
          rowKey={(i) => i.id}
          href={(i) => `/services/catalog/${i.id}`}
          exportName="room-service-menu"
          empty={<EmptyState title="No item matches" />}
          columns={[
            { key: 'name', header: 'Item', cell: (i) => <span className="flex items-center gap-2">{i.photo?.url && <img src={i.photo.url} alt="" className="size-9 shrink-0 rounded-lg object-cover" />}{i.name}{!i.active && <Tag tone="neutral">Off</Tag>}</span>, value: (i) => i.name },
            { key: 'cat', header: 'Category', cell: (i) => MENU_CATEGORY_LABEL[i.category], value: (i) => MENU_CATEGORY_LABEL[i.category], hide: 'lg' },
            { key: 'villa', header: 'Villa', cell: (i) => i.villaName, value: (i) => i.villaName, hide: 'lg' },
            { key: 'hours', header: 'Served', cell: (i) => <span className="text-xs">{hoursLabel(i)}<span className="block text-muted">{leadLabel(i.leadMinutes)}{i.villaOnRequest ? ' · villas on request' : ''}</span></span>, value: (i) => hoursLabel(i), hide: 'xl' },
            { key: 'partner', header: 'Delivered by', cell: (i) => i.partner?.name ?? <span className="text-muted">Our team</span>, value: (i) => i.partner?.name ?? '', hide: 'lg' },
            { key: 'price', header: 'Price', align: 'right', cell: (i) => <span className="tabular">{money(i.price)}<span className="block text-xs text-muted">{PRICE_UNIT_LABEL[i.unit]}</span></span>, value: (i) => i.price },
            { key: 'margin', header: 'Margin', align: 'right', cell: (i) => <span className="tabular">{money(i.margin)}</span>, value: (i) => i.margin, hide: 'lg' },
          ]}
          card={(i) => (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{i.name}</p>
                <p className="truncate text-xs text-muted">
                  {i.villaName} · {money(i.price)} {PRICE_UNIT_LABEL[i.unit]} · {hoursLabel(i)}{i.villaOnRequest ? ', villas on request' : ''}
                </p>
              </div>
              {!i.active && <StatusPill tone="neutral">Off</StatusPill>}
            </div>
          )}
        />
      </Card>
      <Card aria-labelledby="partners-title">
        <CardHeader
          id="partners-title"
          title="Service partners"
          action={
            d.canEdit && (
              <Link to="/services/catalog/partners/new" className={buttonStyles({ variant: 'soft', size: 'sm' })}>
                <Plus aria-hidden className="size-3.5" /> Partner
              </Link>
            )
          }
        />
        <p className="mb-3 text-sm text-muted">Spa therapists, drivers and tour operators who bill the villa. Their bill becomes a cash-out for approval when the order is delivered.</p>
        <ul className="divide-y divide-line">
          {d.partners.map((p) => (
            <li key={p.id} className="py-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <Link to={`/services/catalog/partners/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                  <p className="text-xs text-muted">
                    {PARTNER_KIND_LABEL[p.kind]} · {p.contact} {p.phone} · {d.items.filter((i) => i.partnerId === p.id).length} items
                  </p>
                </div>
                {p.owed !== null && (
                  <Link to="/reports/partner-balances" className="shrink-0 text-right hover:underline">
                    <span className="block text-sm font-semibold tabular">{money(p.owed)}</span>
                    <span className="block text-xs text-muted">owed</span>
                  </Link>
                )}
                {d.canEdit && <EditIcon to={`/services/catalog/partners/${p.id}`} name={p.name} />}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
