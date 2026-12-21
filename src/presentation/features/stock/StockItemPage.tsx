import { MOVEMENT_KIND_LABEL, STOCK_KIND_LABEL } from '@/domain/stock'
import { shortDay } from '@/lib/dates'
import { money } from '@/lib/format'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill, Tag } from '../../ui/Badge'
import { Card, CardHeader } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { signed } from './shared'
import { ItemForm } from './StockForms'

/** One stock item: what each store holds, its movements, and the form that changes it. */
export default function StockItemPage() {
  const { stock } = useServices()
  const { can } = useAccess()
  const resource = useResource('stock.overview', () => stock.overview())
  const bar = { fallback: '/stock?tab=items', label: 'Stock items' }
  const { id, back } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="stock item" back={{ to: bar.fallback, label: 'Back to the items' }}>
      {(d) => {
        const i = d.items.find((x) => x.id === id)
        if (id && !i) return <><PageBar {...bar} /><Missing what="stock item" /></>
        const stores = d.stores.flatMap((s) => s.levels.filter((l) => l.item.id === id).map((l) => ({ ...l, villa: s.villa })))
        const movements = d.movements.filter((m) => m.itemId === id)
        return (
          <RecordPage
            {...bar}
            title={i?.name}
            tag={i && <StatusPill tone={i.active ? 'success' : 'neutral'}>{i.active ? 'Active' : 'Inactive'}</StatusPill>}
            facts={i && [
              ['Code', i.code],
              ['Kind', STOCK_KIND_LABEL[i.kind]],
              ['On hand', `${stores.reduce((n, l) => n + l.onHand, 0)} ${i.unit}`],
              ['Reorder at', i.reorderLevel],
              ...(i.kind === 'minibar' ? [['Minibar par', i.par] as const] : []),
              ['Average cost', money(i.averageCost)],
            ]}
          >
            {can('maintenance', i ? 'edit' : 'create') && <ItemForm initial={i} onDone={i ? resource.reload : back} onCancel={back} />}
            {i && (
              <Card aria-labelledby="item-stores">
                <CardHeader id="item-stores" title="In the stores" />
                {stores.length === 0 ? <p className="text-sm text-muted">No store holds it.</p> : (
                  <DataTable label="In the stores" rows={stores} rowKey={(l) => l.villa.id} columns={[{ key: 'villa', header: 'Store', cell: (l) => l.villa.name }, { key: 'onHand', header: 'On hand', align: 'right', cell: (l) => `${l.onHand} ${i.unit}` }, { key: 'value', header: 'Value', align: 'right', cell: (l) => money(l.value) }, { key: 'state', header: '', cell: (l) => (l.low ? <Tag tone="warning">Low</Tag> : null) }]} />
                )}
              </Card>
            )}
            {i && (
              <Card aria-labelledby="item-moves">
                <CardHeader id="item-moves" title="Movements" action={movements.length > 50 && <span className="text-xs text-muted">Last 50 of {movements.length}</span>} />
                {movements.length === 0 ? <p className="text-sm text-muted">Nothing moved yet.</p> : (
                  <DataTable label="Movements" rows={movements.slice(0, 50)} rowKey={(m) => m.id} columns={[{ key: 'on', header: 'Date', cell: (m) => shortDay(m.on) }, { key: 'number', header: 'Number', cell: (m) => <span className="font-mono text-xs">{m.number}</span> }, { key: 'villa', header: 'Store', cell: (m) => m.villaName }, { key: 'kind', header: 'Movement', cell: (m) => MOVEMENT_KIND_LABEL[m.kind] }, { key: 'reason', header: 'Reason', cell: (m) => m.reason }, { key: 'qty', header: 'Quantity', align: 'right', cell: (m) => signed(m.quantity) }]} />
                )}
              </Card>
            )}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
