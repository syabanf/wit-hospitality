import { Link, useSearchParams } from 'react-router'
import { RECEIPT_STATUS_LABEL } from '@/domain/stock'
import { fullDay } from '@/lib/dates'
import { money } from '@/lib/format'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { AttachmentList } from '../shared/Attachments'
import { RECEIPT_TONE } from './shared'
import { CancelReceiptForm, ReceiptForm } from './StockForms'

/** One purchase into a store: its lines and cash-out, and the way to correct or cancel it after a rejection. */
export default function ReceiptPage() {
  const { stock } = useServices()
  const [params, setParams] = useSearchParams()
  const resource = useResource('stock.overview', () => stock.overview())
  const bar = { fallback: '/stock?tab=receipts', label: 'Stock receipts' }
  const { id, back } = useRecordForm(bar.fallback, resource.reload)
  const fix = params.get('cancel') ? 'cancel' : 'correct'
  return (
    <Gate resource={resource} what="receipt" back={{ to: bar.fallback, label: 'Back to the receipts' }}>
      {(d) => {
        const r = d.receipts.find((x) => x.id === id)
        if (!r) return <><PageBar {...bar} /><Missing what="receipt" /></>
        const item = (itemId: string) => d.items.find((i) => i.id === itemId)
        return (
          <RecordPage
            {...bar}
            title={`${r.number}, ${r.supplier || 'opening stock'}`}
            tag={<StatusPill tone={RECEIPT_TONE(r.status)}>{RECEIPT_STATUS_LABEL[r.status]}</StatusPill>}
            actions={r.entry && <Link to={`/finance/transactions/${r.entry.id}`} className={buttonStyles({ variant: 'card' })}>Open {r.entry.number}</Link>}
            facts={[
              ['Store', r.villaName],
              ['Received', fullDay(r.receivedOn)],
              ['Total', money(r.total)],
              ['Reference', r.reference || 'None'],
              ...(r.entry?.rejectionReason ? [['Rejected because', r.entry.rejectionReason] as const] : []),
            ]}
          >
            <Card aria-labelledby="receipt-lines">
              <CardHeader id="receipt-lines" title="Items" />
              <DataTable label="Items" rows={r.lines} rowKey={(l) => l.itemId} columns={[{ key: 'item', header: 'Item', cell: (l) => <Link to={`/stock/items/${l.itemId}`} className="font-medium hover:underline">{item(l.itemId)?.name ?? l.itemId}</Link> }, { key: 'qty', header: 'Quantity', align: 'right', cell: (l) => `${l.quantity} ${item(l.itemId)?.unit ?? ''}` }, { key: 'cost', header: 'Unit cost', align: 'right', cell: (l) => money(l.unitCost) }, { key: 'total', header: 'Total', align: 'right', cell: (l) => money(l.quantity * l.unitCost) }]} />
              {r.attachments.length > 0 && <div className="mt-4"><AttachmentList files={r.attachments} /></div>}
            </Card>
            {r.mayFix && (
              <>
                <Tabs label="Fix the purchase" value={fix} onChange={(v) => setParams(v === 'cancel' ? { cancel: '1' } : {}, { replace: true })} options={[{ value: 'correct', label: 'Correct and resubmit' }, { value: 'cancel', label: 'Cancel the purchase' }]} />
                {fix === 'cancel' ? <CancelReceiptForm receipt={r} onDone={resource.reload} onCancel={back} /> : <ReceiptForm catalog={d.catalog} items={d.items} villaId={r.villaId} onDone={resource.reload} onCancel={back} correcting={{ ...r, rejectionReason: r.entry?.rejectionReason ?? null }} />}
              </>
            )}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
