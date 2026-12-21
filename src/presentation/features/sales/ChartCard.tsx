import type { ReactNode } from 'react'
import type { SalesWorkspace } from '@/application/sales'
import { lastSync } from '@/domain/sales/figures'
import type { Connector } from '@/domain/sales/model'
import { cn } from '@/lib/cn'
import { Card, CardHeader } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { when } from '../relations/shared'

/** Where the figures of a chart come from and how old they are; a failed feed never reads as fresh. */
export function Source({ w, feed, villaId = '' }: { w: SalesWorkspace; feed?: Connector; villaId?: string }) {
  if (!feed) return <>Sales records, live</>
  const { at, stale } = lastSync(w.runs, feed, w.today, villaId)
  return <span className={cn(stale && 'font-medium text-accent-text')}>{at ? `${stale ? 'Stale. ' : ''}Last sync ${when(at)}, simulated` : 'Never synced'}</span>
}

export interface ChartData {
  head: readonly string[]
  rows: ReadonlyArray<readonly ReactNode[]>
}

/** A chart with its period, units and source, and the same figures as a table for anyone who reads rather than looks. */
export function ChartCard({ w, title, note, feed, villaId, data, action, className, children }: { w: SalesWorkspace; title: string; note: string; feed?: Connector; villaId?: string; data?: ChartData; action?: ReactNode; className?: string; children: ReactNode }) {
  const empty = data !== undefined && data.rows.length === 0
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader title={title} action={action} />
      <p className="-mt-2 mb-4 text-xs text-muted">{note}</p>
      <div className="grow">{empty ? <p className="text-sm text-muted">No data in this view.</p> : children}</div>
      <div className="mt-4 border-t border-line pt-3 text-xs text-muted">
        <p>
          <Source w={w} feed={feed} villaId={villaId} />
        </p>
        {data && !empty && (
          <details className="mt-1">
            <summary className="cursor-pointer font-medium text-fg">Show the figures</summary>
            <DataTable<{ cells: readonly ReactNode[]; i: number }> className="mt-2" label={`${title}, figures`} rows={data.rows.map((cells, i) => ({ cells, i }))} rowKey={(r) => String(r.i)} columns={data.head.map((h, n) => ({ key: h, header: h, align: n === 0 ? ('left' as const) : ('right' as const), cell: (r) => r.cells[n] }))} />
          </details>
        )}
      </div>
    </Card>
  )
}
