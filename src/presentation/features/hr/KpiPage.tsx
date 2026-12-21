import { Link } from 'react-router'
import { Plus, Search } from 'lucide-react'
import { kpiBand, KPI_BAND_LABEL } from '@/domain/people'
import { shortDay } from '@/lib/dates'
import { useAccess } from '../../hooks/useAccess'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill, Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { ListTable } from '../../ui/ListTable'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { StatTile } from '../../ui/StatTile'
import { TableToolbar } from '../../ui/TableToolbar'
import { KPI_TONE } from '../shared/tones'
import { useFilters } from './useFilters'

/** Quarterly scorecards: HR or a manager writes targets and results, the employee reads the published one. */
export default function KpiPage() {
  const { people, clock } = useServices()
  const { can } = useAccess()
  const data = useResource('people.kpis', () => people.kpis())
  const { values, set, clear, active } = useFilters(['period', 'employee', 'status', 'q', 'band'] as const)
  if (data.status === 'error' && !data.data) return <ErrorState error={data.error} onRetry={data.reload} />
  if (!data.data) return <CardSkeleton lines={8} />
  const d = data.data
  const q = values.q.trim().toLowerCase()
  const rows = d.rows.filter((r) => (!values.period || r.period === values.period) && (!values.employee || r.employeeId === values.employee) && (!values.status || r.status === values.status) && (!values.band || kpiBand(r.score) === values.band) && (!q || r.employeeName.toLowerCase().includes(q)))
  const bands = ['exceeds', 'meets', 'below'] as const
  const periods = [...new Set(d.rows.map((r) => r.period))].sort().reverse()
  const published = d.rows.filter((r) => r.status === 'published' && r.period === d.quarter)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">Targets, results and weights per quarter. The score caps each indicator at 120% of target; 90 and above is on target.</p>
        {can('hr', 'edit') && (
          <Link to={`/hr/kpi/new${values.employee && `?employee=${values.employee}`}`} className={buttonStyles({ variant: 'accent' })}>
            <Plus aria-hidden className="size-4" /> New review
          </Link>
        )}
      </div>
      <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={`Published, ${d.quarter}`} value={published.length} hint={`of ${d.employees.length} active`} onClick={() => set({ period: d.quarter, status: 'published' })} active={values.period === d.quarter && values.status === 'published'} />
        <StatTile label="Average score" value={published.length ? Math.round(published.reduce((s, r) => s + r.score, 0) / published.length) : 0} hint="This quarter" onClick={() => set({ period: d.quarter })} active={values.period === d.quarter && !values.status} />
        <StatTile label="Below target" value={published.filter((r) => kpiBand(r.score) === 'below').length} active={values.band === 'below'} onClick={() => set({ band: values.band === 'below' ? '' : 'below' })} />
        <StatTile label="Drafts" value={d.rows.filter((r) => r.status === 'draft').length} onClick={() => set({ status: values.status === 'draft' ? '' : 'draft' })} active={values.status === 'draft'} />
      </div>
      <Card className="p-0">
        <TableToolbar
          chips={[{ value: '', label: 'All', count: d.rows.length }, ...bands.map((b) => ({ value: b, label: KPI_BAND_LABEL[b], count: d.rows.filter((r) => kpiBand(r.score) === b).length }))]}
          chip={values.band}
          chipLabel="Filter by result"
          onChip={(b) => set({ band: b })}
          summary={`${rows.length} of ${d.rows.length} reviews`}
          search={<Input className="h-10" icon={<Search className="size-4" />} placeholder="Employee" aria-label="Search reviews" value={values.q} onChange={(e) => set({ q: e.target.value })} />}
          filters={
            <>
              <Select aria-label="Quarter" value={values.period} options={[{ value: '', label: 'All quarters' }, ...periods.map((p) => ({ value: p, label: p }))]} onChange={(e) => set({ period: e.target.value })} />
              <Select aria-label="Employee" value={values.employee} options={[{ value: '', label: 'Everyone' }, ...d.employees.map((e) => ({ value: e.id, label: e.name }))]} onChange={(e) => set({ employee: e.target.value })} />
              <Select aria-label="Status" value={values.status} options={[{ value: '', label: 'Draft and published' }, { value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft' }]} onChange={(e) => set({ status: e.target.value })} />
            </>
          }
          active={active}
          onClear={clear}
        />
        <div className="overflow-x-auto">
          <ListTable
            label="KPI reviews"
            rows={rows}
            rowKey={(r) => r.id}
            href={(r) => `/hr/kpi/${r.id}`}
            exportName="kpi-reviews"
            exportDate={clock.today()}
            empty={<EmptyState title="No review matches" action={<Button size="sm" variant="solid" onClick={clear}>Clear filters</Button>} />}
            columns={[
              { key: 'name', header: 'Employee', cell: (r) => r.employeeName, value: (r) => r.employeeName },
              { key: 'period', header: 'Quarter', cell: (r) => <span className="font-mono text-xs">{r.period}</span>, value: (r) => r.period, hide: 'lg' },
              { key: 'items', header: 'Indicators', cell: (r) => <span className="line-clamp-1 text-muted">{r.items.map((i) => i.name).join(', ')}</span>, value: (r) => r.items.length, hide: 'lg' },
              { key: 'score', header: 'Score', align: 'right', cell: (r) => <Tag tone={KPI_TONE[kpiBand(r.score)]}>{r.score}</Tag>, value: (r) => r.score },
              { key: 'band', header: 'Result', cell: (r) => KPI_BAND_LABEL[kpiBand(r.score)], value: (r) => KPI_BAND_LABEL[kpiBand(r.score)], hide: 'xl' },
              { key: 'reviewer', header: 'Reviewer', cell: (r) => r.reviewer, value: (r) => r.reviewer, hide: 'xl' },
              { key: 'on', header: 'Reviewed', cell: (r) => shortDay(r.reviewedOn), value: (r) => r.reviewedOn, hide: 'lg' },
              { key: 'status', header: 'Status', cell: (r) => <StatusPill tone={r.status === 'published' ? 'success' : 'neutral'}>{r.status === 'published' ? 'Published' : 'Draft'}</StatusPill>, value: (r) => r.status },
            ]}
            card={(r) => (
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.employeeName}</p>
                  <p className="text-xs text-muted">
                    {r.period} · {r.status === 'published' ? KPI_BAND_LABEL[kpiBand(r.score)] : 'Draft'}
                  </p>
                </div>
                <Tag tone={KPI_TONE[kpiBand(r.score)]}>{r.score}</Tag>
              </div>
            )}
          />
        </div>
      </Card>
    </div>
  )
}
