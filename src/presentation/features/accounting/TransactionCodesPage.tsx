import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { CODE_KIND_LABEL, DEPARTMENT_LABEL, type TransactionCode } from '@/domain/transactionCode'
import { cn } from '@/lib/cn'
import { money } from '@/lib/format'
import { useAccess } from '../../hooks/useAccess'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { EditIcon } from '../../ui/EditIcon'
import { CardSkeleton, ErrorState } from '../../ui/States'
import { StatTile } from '../../ui/StatTile'
import { Switch } from '../../ui/Switch'
import { useToast } from '../../ui/useToast'

/** Folio transaction codes with the revenue account each books to; finance adds and retires them here. */
export default function TransactionCodesPage() {
  const { accounting } = useServices()
  const { can } = useAccess()
  const toast = useToast()
  const data = useResource('accounting.transactionCodes', () => accounting.transactionCodes())
  const editable = can('finance', 'edit')

  async function toggle(c: TransactionCode, active: boolean) {
    try {
      await accounting.setTransactionCodeActive(c.id, active)
      toast({ title: active ? `Restored ${c.code}` : `Deactivated ${c.code}`, description: active ? 'The desk can post on it again.' : 'Lines already posted keep it; new postings cannot pick it.' })
      data.reload()
    } catch (error) {
      toast({ tone: 'danger', title: `Could not change ${c.code}`, description: error instanceof Error ? error.message : undefined })
    }
  }

  if (data.status === 'error' && !data.data) return <ErrorState error={data.error} onRetry={data.reload} />
  if (!data.data) return <CardSkeleton lines={8} />
  const { codes } = data.data
  const revenue = codes.filter((c) => c.kind !== 'payment')
  const top = [...revenue].sort((a, b) => b.revenue - a.revenue)[0]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 min-[1360px]:grid-cols-4">
        <StatTile label="Charge codes" value={revenue.filter((c) => c.active).length} hint={`${codes.filter((c) => !c.active).length} inactive`} />
        <StatTile label="Payment codes" value={codes.filter((c) => c.kind === 'payment').length} hint="One per payment method" />
        <StatTile label="Revenue this year" value={money(revenue.reduce((s, c) => s + c.revenue, 0))} hint="On coded journal lines" to="/reports/revenue-codes" />
        <StatTile label="Top code" value={top?.code ?? 'None'} hint={top ? money(top.revenue) : ''} to="/reports/revenue-codes" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">
          Every folio line carries a code: room nights post on ROOM, menu items on the code of their category, manual charges on the code the desk picks, payments on their method. A charge code names the revenue account its lines book to, so this page decides guest revenue; the{' '}
          <Link to="/finance/categories" className="font-medium text-fg underline">
            Categories page
          </Link>{' '}
          maps the cash entries that are not guest money.
        </p>
        {editable && (
          <Link to="/accounting/transaction-codes/new" className={buttonStyles({ variant: 'accent' })}>
            <Plus aria-hidden className="size-4" /> Code
          </Link>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {(['charge', 'payment'] as const).map((group) => (
          <Card key={group} aria-labelledby={`tc-${group}`}>
            <CardHeader id={`tc-${group}`} title={group === 'charge' ? 'Charges and rebates' : 'Payments'} />
            <ul className="divide-y divide-line">
              {codes
                .filter((c) => (group === 'payment' ? c.kind === 'payment' : c.kind !== 'payment'))
                .map((c) => (
                  <li key={c.id} className={cn('flex items-center gap-3 py-2.5', !c.active && 'opacity-60')}>
                    <span className="w-16 shrink-0 font-mono text-xs font-semibold">{c.code}</span>
                    <Link to={`/accounting/transaction-codes/${c.id}`} className="min-w-0 flex-1 hover:underline">
                      <span className="block truncate text-sm font-medium">{c.name}</span>
                      <span className="block truncate text-xs text-muted">
                        {DEPARTMENT_LABEL[c.department]} · {c.account ? `${c.account.code} ${c.account.name}` : 'Books by its cash entry'}
                      </span>
                    </Link>
                    {c.kind === 'rebate' && <Tag tone="info">{CODE_KIND_LABEL.rebate}</Tag>}
                    {c.kind !== 'payment' && <span className="shrink-0 text-sm font-semibold tabular">{money(c.revenue)}</span>}
                    {editable && <EditIcon to={`/accounting/transaction-codes/${c.id}`} name={c.code} />}
                    <Switch label={`${c.code} active`} checked={c.active} disabled={!editable} onChange={(on) => void toggle(c, on)} />
                  </li>
                ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  )
}
