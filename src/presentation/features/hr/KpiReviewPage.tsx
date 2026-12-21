import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Plus, Trash2 } from 'lucide-react'
import type { KpiView } from '@/application/views'
import type { Employee } from '@/domain/hr'
import { kpiBand, kpiScore, KPI_BAND_LABEL, type KpiInput, type KpiItem, type KpiStatus } from '@/domain/people'
import { fullDay } from '@/lib/dates'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill, Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { Input, Select } from '../../ui/Field'
import { fieldErrors } from '../../ui/fieldErrors'
import { Field, Textarea } from '../../ui/Form'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { useToast, type ToastInput } from '../../ui/useToast'
import { KPI_TONE } from '../shared/tones'

const BLANK_ITEM: KpiItem = { name: '', target: 100, actual: 0, weight: 0, unit: '%' }

interface ReviewFormProps {
  initial?: KpiView
  employeeId: string
  quarter: string
  employees: readonly Employee[]
  onSaved: (note: ToastInput) => void
  onCancel: () => void
}

function ReviewForm({ initial, employeeId, quarter, employees, onSaved, onCancel }: ReviewFormProps) {
  const { people } = useServices()
  const toast = useToast()
  const [input, setInput] = useState<KpiInput>(() =>
    initial
      ? { employeeId: initial.employeeId, period: initial.period, items: initial.items.map((i) => ({ ...i })), status: initial.status, note: initial.note }
      : { employeeId, period: quarter, items: [{ ...BLANK_ITEM, name: 'Guest review score', target: 4.7, unit: '/5', weight: 40 }, { ...BLANK_ITEM, name: 'Attendance', target: 98, weight: 60 }], status: 'draft', note: '' },
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<KpiStatus | null>(null)
  const patch = (p: Partial<KpiInput>) => setInput({ ...input, ...p })
  const setItem = (i: number, p: Partial<KpiItem>) => patch({ items: input.items.map((it, n) => (n === i ? { ...it, ...p } : it)) })
  const score = kpiScore(input.items)
  const weight = input.items.reduce((s, i) => s + i.weight, 0)

  async function save(status: KpiStatus) {
    setSaving(status)
    setErrors({})
    try {
      const r = await people.saveKpi(initial?.id ?? null, { ...input, status })
      onSaved({ title: status === 'published' ? 'Review published' : 'Review saved', description: `${r.period} · score ${kpiScore(r.items)}` })
    } catch (error) {
      const e = fieldErrors(error)
      setErrors(e)
      toast({ tone: 'danger', title: 'Could not save the review', description: Object.values(e)[0] })
    } finally {
      setSaving(null)
    }
  }

  return (
    <Card as="div" aria-label={initial ? 'Edit review' : 'New review'}>
      <CardHeader title={initial ? 'Edit review' : 'New review'} action={<Tag tone={KPI_TONE[kpiBand(score)]}>Score {score}</Tag>} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Employee" htmlFor="k-emp" error={errors.employeeId}>
          <Select id="k-emp" className="w-full" value={input.employeeId} options={[{ value: '', label: 'Pick the employee' }, ...employees.map((e) => ({ value: e.id, label: e.name }))]} onChange={(e) => patch({ employeeId: e.target.value })} />
        </Field>
        <Field label="Quarter" htmlFor="k-period" error={errors.period} hint="For example 2026-Q4">
          <Input id="k-period" className="font-mono" value={input.period} onChange={(e) => patch({ period: e.target.value.toUpperCase() })} />
        </Field>
      </div>
      <div className="mt-4">
        <p className="mb-2 text-xs font-medium text-muted">Indicators</p>
        {errors.items && <p role="alert" className="mb-2 text-xs font-medium text-danger">{errors.items}</p>}
        <ul className="space-y-2">
          {input.items.map((item, i) => (
            <li key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_5rem_5rem_2.5rem]">
              <Input aria-label={`Indicator ${i + 1}`} className="col-span-2 sm:col-span-1" value={item.name} onChange={(e) => setItem(i, { name: e.target.value })} placeholder="Rooms turned over on time" />
              <Input aria-label={`Target ${i + 1}`} type="number" inputMode="decimal" step="any" className="tabular" value={item.target} onChange={(e) => setItem(i, { target: Number(e.target.value) })} />
              <Input aria-label={`Actual ${i + 1}`} type="number" inputMode="decimal" step="any" className="tabular" value={item.actual} onChange={(e) => setItem(i, { actual: Number(e.target.value) })} />
              <Input aria-label={`Weight ${i + 1}, percent`} type="number" inputMode="numeric" min={0} max={100} className="tabular" value={item.weight} onChange={(e) => setItem(i, { weight: Number(e.target.value) })} />
              <Input aria-label={`Unit ${i + 1}`} value={item.unit} onChange={(e) => setItem(i, { unit: e.target.value })} placeholder="%" />
              <Button variant="ghost" size="icon" aria-label={`Remove indicator ${i + 1}`} onClick={() => patch({ items: input.items.filter((_, n) => n !== i) })}>
                <Trash2 aria-hidden className="size-4" />
              </Button>
              {errors[`items.${i}.name`] && <p role="alert" className="col-span-full text-xs font-medium text-danger">{errors[`items.${i}.name`]}</p>}
            </li>
          ))}
        </ul>
        <p className="mt-2 hidden text-xs text-muted sm:block">Columns: indicator, target, actual, weight, unit.</p>
        <div className="mt-2 flex items-center gap-3">
          <Button variant="soft" size="sm" onClick={() => patch({ items: [...input.items, { ...BLANK_ITEM, weight: Math.max(0, 100 - weight) }] })}>
            <Plus aria-hidden className="size-3.5" /> Indicator
          </Button>
          <span className={weight === 100 ? 'text-xs text-muted' : 'text-xs font-medium text-danger'}>{weight}% weighted</span>
        </div>
      </div>
      <Field label="Note to the employee" htmlFor="k-note" className="mt-4">
        <Textarea id="k-note" rows={2} value={input.note} onChange={(e) => patch({ note: e.target.value })} />
      </Field>
      {errors.form && <p role="alert" className="mt-3 text-xs font-medium text-danger">{errors.form}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="accent" loading={saving === 'published'} onClick={() => void save('published')}>
          Publish
        </Button>
        <Button variant="solid" loading={saving === 'draft'} onClick={() => void save('draft')}>
          Save draft
        </Button>
        <Button variant="soft" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </Card>
  )
}

/** One quarterly review: the score per indicator, and the form that changes it. */
export default function KpiReviewPage() {
  const { people } = useServices()
  const { can } = useAccess()
  const [params] = useSearchParams()
  const resource = useResource('people.kpis', () => people.kpis())
  const bar = { fallback: '/hr/kpi', label: 'KPI reviews' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="review" back={{ to: bar.fallback, label: 'Back to the reviews' }}>
      {(d) => {
        const r = d.rows.find((x) => x.id === id)
        if (id && !r) return <><PageBar {...bar} /><Missing what="review" /></>
        return (
          <RecordPage
            {...bar}
            title={r && `${r.employeeName}, ${r.period}`}
            tag={r && <><Tag tone={KPI_TONE[kpiBand(r.score)]}>{KPI_BAND_LABEL[kpiBand(r.score)]}</Tag><StatusPill tone={r.status === 'published' ? 'success' : 'neutral'}>{r.status === 'published' ? 'Published' : 'Draft'}</StatusPill></>}
            actions={r && <Link to={`/hr/employees/${r.employeeId}`} className={buttonStyles({ variant: 'card' })}>Employee record</Link>}
            facts={r && [['Score', r.score], ['Reviewer', r.reviewer], ['Reviewed', fullDay(r.reviewedOn)], ['Note', r.note || 'None']]}
          >
            {can('hr', 'edit') ? (
              <ReviewForm initial={r} employeeId={params.get('employee') ?? d.employees[0]?.id ?? ''} quarter={d.quarter} employees={d.employees} onSaved={saved} onCancel={back} />
            ) : r && (
              <Card aria-labelledby="kpi-items">
                <CardHeader id="kpi-items" title="Indicators" />
                <DataTable label="Indicators" rows={r.items} rowKey={(i) => i.name} columns={[{ key: 'name', header: 'Indicator', cell: (i) => i.name }, { key: 'target', header: 'Target', align: 'right', cell: (i) => `${i.target} ${i.unit}` }, { key: 'actual', header: 'Actual', align: 'right', cell: (i) => `${i.actual} ${i.unit}` }, { key: 'weight', header: 'Weight', align: 'right', cell: (i) => `${i.weight}%` }]} />
              </Card>
            )}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
