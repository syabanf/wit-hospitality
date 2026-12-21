import { createContext, use, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { ATTACHMENT_ACCEPT } from '@/domain/attachment'
import { EXPORT_FREE_ROWS } from '@/domain/sales/commands'
import type { Resource } from '@/domain/sales/permissions'
import type { CommandResult, SalesCommand, SalesCommands } from '@/domain/sales/commands'
import { cn } from '@/lib/cn'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import type { ButtonVariant } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { CheckboxGrid } from '../../ui/CheckboxGrid'
import { Input, Select } from '../../ui/Field'
import { Field, Textarea } from '../../ui/Form'
import { Gate } from '../../ui/Gate'
import { ListTable, type Column } from '../../ui/ListTable'
import { EmptyState } from '../../ui/States'
import { Switch } from '../../ui/Switch'
import { TableToolbar, type Chip } from '../../ui/TableToolbar'
import { FormValues, type FormField } from './formValues'
import { useSales, type Filters, type SalesAct } from './useSales'

const Act = createContext<SalesAct | null>(null)

/** Loads the sales workspace and hands it to the page with the command runner. */
export function SalesPage({ children }: { children: (w: SalesWorkspace, act: SalesAct) => ReactNode }) {
  const { resource, act } = useSales()
  return (
    <Gate resource={resource} what="page" back={{ to: '/sales', label: 'Back to sales' }}>
      {(w) => <Act value={{ ...act, w }}>{children(w, { ...act, w })}</Act>}
    </Gate>
  )
}

/** Shown on a form page to someone whose position cannot use it. */
export const NotYours = ({ action }: { action: string }) => <EmptyState title="Not for your position">{`Someone in sales ${action}. You can read the records.`}</EmptyState>

function Checks({ field: f, error }: { field: FormField; error?: string }) {
  const [on, setOn] = useState<readonly string[]>(f.values ?? [])
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-1.5 text-sm font-medium">{f.label}</legend>
      <CheckboxGrid name={f.name} options={(f.options ?? []).map((o) => ({ id: o.value, label: o.label }))} selected={on} onChange={setOn} />
      {error ? <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{error}</p> : f.hint && <p className="mt-1.5 text-xs text-muted">{f.hint}</p>}
    </fieldset>
  )
}

function FormControl({ field: f, id, error }: { field: FormField; id: string; error?: string }) {
  const shared = { id, name: f.name, 'aria-invalid': error ? true : undefined }
  if (f.type === 'checks') return <Checks field={f} error={error} />
  if (f.type === 'switch')
    return (
      <label htmlFor={id} className="flex min-h-12 cursor-pointer items-center gap-3 self-end rounded-panel bg-raised px-4 text-sm font-medium">
        <input type="checkbox" {...shared} defaultChecked={Boolean(f.value)} className="size-4 accent-(--color-accent-strong)" />
        {f.label}
      </label>
    )
  const value = f.value === null || f.value === undefined ? '' : String(f.value)
  return (
    <Field label={f.label} htmlFor={id} error={error} hint={f.hint} className={f.wide || f.type === 'textarea' ? 'sm:col-span-2' : undefined}>
      {f.type === 'select' ? (
        <Select {...shared} className="w-full" defaultValue={value} options={f.options ?? []} />
      ) : f.type === 'textarea' ? (
        <Textarea {...shared} defaultValue={value} />
      ) : f.type === 'file' ? (
        <input type="file" {...shared} accept={ATTACHMENT_ACCEPT} className="block w-full rounded-panel border border-dashed border-line-strong p-3 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-control file:px-3.5 file:py-2 file:text-sm file:font-medium" />
      ) : (
        <Input {...shared} type={f.type ?? 'text'} step={f.type === 'number' ? 'any' : undefined} min={f.type === 'number' ? 0 : undefined} inputMode={f.type === 'number' ? 'decimal' : undefined} defaultValue={value} />
      )}
    </Field>
  )
}

interface CommandFormProps<C extends SalesCommand> {
  act: SalesAct
  command: C
  fields: readonly FormField[]
  input: (v: FormValues) => SalesCommands[C] | Promise<SalesCommands[C]>
  submit: string
  /** The toast once it is saved. */
  done: string
  onDone?: (result: CommandResult) => void
  /** Tells repeats of one form on a page apart. */
  id?: string
  variant?: ButtonVariant
  children?: ReactNode
}

/** A form for one command; it hides from people whose position cannot run it. */
export function CommandForm<C extends SalesCommand>({ act, command, fields, input, submit, done, onDone, id = '', variant = 'accent', children }: CommandFormProps<C>) {
  const uid = useId()
  const [round, setRound] = useState(0)
  if (!act.w.may(command)) return null
  const key = command + id
  const errors = act.failed?.key === key ? act.failed.errors : {}
  const shown = new Set(fields.map((f) => f.name))
  const other = Object.entries(errors).find(([name]) => !shown.has(name))?.[1]

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = new FormValues(new FormData(e.currentTarget))
    const result = await act.run(command, async () => input(values), done, key)
    if (!result) return
    setRound((n) => n + 1)
    onDone?.(result)
  }
  return (
    <form key={round} onSubmit={onSubmit} noValidate className="space-y-4">
      {fields.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <FormControl key={f.name} field={f} id={`${uid}-${f.name}`} error={errors[f.name]} />
          ))}
        </div>
      )}
      {children}
      {other && (
        <p role="alert" className="text-sm font-medium text-danger">
          {other}
        </p>
      )}
      <Button type="submit" variant={variant} loading={act.busy === key}>
        {submit}
      </Button>
    </form>
  )
}

/** A command that needs no answers. */
export function CommandButton<C extends SalesCommand>({ act, command, input, done, id = '', variant = 'card', size, children }: { act: SalesAct; command: C; input: SalesCommands[C]; done: string; id?: string; variant?: ButtonVariant; size?: 'sm' | 'md'; children: ReactNode }) {
  if (!act.w.may(command)) return null
  const key = command + id
  return (
    <Button variant={variant} size={size} loading={act.busy === key} onClick={() => void act.run(command, input, done, key)}>
      {children}
    </Button>
  )
}

/** A card that opens its form on demand, for steps people take now and then. */
export function FoldCard({ title, hint, open = false, children }: { title: string; hint?: string; open?: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(open)
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          {hint && <p className="text-sm text-muted">{hint}</p>}
        </div>
        <Button size="sm" variant="soft" aria-expanded={shown} onClick={() => setShown(!shown)}>
          {shown ? 'Hide' : 'Open'}
        </Button>
      </div>
      {shown && <div className="mt-4">{children}</div>}
    </Card>
  )
}

/** A setting that is on or off, with what it does. */
export function Toggle({ label, hint, checked, onChange, disabled, className }: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-4 py-2.5', className)}>
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <Switch label={label} checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  )
}

export const OnOff = ({ on }: { on: boolean }) => <StatusPill tone={on ? 'success' : 'neutral'}>{on ? 'Active' : 'Switched off'}</StatusPill>

export function Panel({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader title={title} action={action} />
      {children}
    </Card>
  )
}

interface SalesTableProps<T, C extends string> {
  label: string
  rows: readonly T[]
  total: number
  columns: readonly Column<T>[]
  rowKey: (row: T) => string
  href: (row: T) => string
  f: Filters
  chips?: readonly Chip<C>[]
  /** The search box's hint; leave out for a table without search. */
  search?: string
  selects?: ReadonlyArray<{ name: string; label: string; options: ReadonlyArray<{ value: string; label: string }> }>
  extra?: ReactNode
  empty?: ReactNode
  /** Edit, Delete and other buttons at the end of each row. */
  actions?: (row: T) => ReactNode
  exportName?: string
  /** The part of sales the rows belong to: the permission matrix decides who downloads them. */
  part?: Resource
  today: string
  defaultSort?: { key: string; dir: 'asc' | 'desc' }
}

/** The register every sales list uses: chips, search and pickers in the URL, a table, and cards on a phone built from the same columns. */
export function SalesTable<T, C extends string>({ label, rows, total, columns, rowKey, href, f, chips, search, selects = [], extra, empty, actions, exportName, part = 'reports', today, defaultSort }: SalesTableProps<T, C>) {
  const [first, ...rest] = columns
  const names = ['q', 'status', ...selects.map((s) => s.name)]
  const act = use(Act)
  const [asking, setAsking] = useState<{ rows: number; go: () => void } | null>(null)
  const mayExport = !act || act.w.exports(part)
  return (
    <Card className="p-0">
      <TableToolbar
        chips={chips}
        chip={f.get('status') as C}
        onChip={(v) => f.set({ status: v })}
        search={search && <Input type="search" aria-label={search} placeholder={search} icon={<Search aria-hidden className="size-4" />} value={f.get('q')} onChange={(e) => f.set({ q: e.target.value })} className="h-10" />}
        filters={
          <>
            {selects.map((s) => (
              <Select key={s.name} compact aria-label={s.label} value={f.get(s.name)} options={s.options} onChange={(e) => f.set({ [s.name]: e.target.value })} />
            ))}
            {extra}
          </>
        }
        active={f.active(names)}
        onClear={f.clear}
        summary={`${rows.length} of ${total}`}
      />
      {asking && act && (
        <div className="border-b border-line bg-raised/60 p-5">
          <p className="mb-3 text-sm font-medium">{asking.rows} rows: say why you need the file</p>
          <CommandForm act={act} command="logExport" submit="Download" done="Download started" fields={[{ name: 'reason', label: 'Reason', wide: true }]} input={(v) => ({ report: label, rows: asking.rows, reason: v.text('reason') })} onDone={() => { asking.go(); setAsking(null) }}>
            <Button variant="soft" onClick={() => setAsking(null)}>Cancel</Button>
          </CommandForm>
        </div>
      )}
      <ListTable
        label={label}
        rows={rows}
        columns={columns}
        rowKey={rowKey}
        href={href}
        defaultSort={defaultSort}
        actions={actions}
        exportName={mayExport ? exportName : undefined}
        onExport={act ? (n, go) => (n > EXPORT_FREE_ROWS ? setAsking({ rows: n, go }) : void act.run('logExport', { report: label, rows: n, reason: '' }, 'Download started').then((ok) => ok && go())) : undefined}
        exportDate={today}
        empty={empty ?? <EmptyState title="Nothing matches">Change or clear the filters.</EmptyState>}
        card={(row) => (
          <>
            <div className="font-medium">{first?.cell(row)}</div>
            <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              {rest.map((c) => (
                <div key={c.key} className="flex min-w-0 flex-wrap items-center gap-x-1.5">
                  <dt className="text-muted">{c.header}</dt>
                  <dd className="min-w-0 break-words">{c.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      />
    </Card>
  )
}

/** A share of a whole as a bar, red until it reaches the target. */
export function Meter({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <span className="text-muted">N/A</span>
  return (
    <span className="flex items-center justify-end gap-2">
      <span role="img" aria-label={`${label}: ${Math.round(value * 100)}%`} className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-control sm:block">
        <span className={cn('block h-full rounded-full', value >= 1 ? 'bg-success' : 'bg-accent')} style={{ width: `${Math.min(100, value * 100)}%` }} />
      </span>
      <span className="tabular">{Math.round(value * 100)}%</span>
    </span>
  )
}

/** Labelled bars, longest first: value per person, stage or channel. */
export function BarList({ rows, format, label, top: least = 1, onPick }: { rows: ReadonlyArray<{ id: string; label: string; value: number; note?: string }>; format: (n: number) => string; label: string; /** The value a full bar stands for, when no row reaches it. */ top?: number; onPick?: (id: string) => void }) {
  const top = Math.max(least, ...rows.map((r) => r.value))
  if (rows.length === 0) return <p className="text-sm text-muted">Nothing to compare yet.</p>
  return (
    <ul aria-label={label} className="space-y-3">
      {rows.map((r) => (
        <li key={r.id}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            {onPick ? <button type="button" onClick={() => onPick(r.id)} className="min-w-0 cursor-pointer truncate text-left hover:underline">{r.label}</button> : <span className="min-w-0 truncate">{r.label}</span>}
            <span className="shrink-0 font-medium tabular">
              {format(r.value)} {r.note && <span className="font-normal text-muted">{r.note}</span>}
            </span>
          </div>
          <div aria-hidden className="mt-1.5 h-2 rounded-full bg-control">
            <div className="h-full rounded-full bg-accent" style={{ width: `${(r.value / top) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Horizontal bars split into parts, with the legend above them. */
export function StackedBars({ rows, series, format, label }: { rows: ReadonlyArray<{ id: string; label: string; values: readonly number[] }>; series: ReadonlyArray<{ label: string; color: string }>; format: (n: number) => string; label: string }) {
  const totals = rows.map((r) => r.values.reduce((a, b) => a + b, 0))
  const top = Math.max(1, ...totals)
  return (
    <div role="group" aria-label={label}>
      <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {series.map((s) => (
          <li key={s.label} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full" style={{ background: s.color }} /> {s.label}
          </li>
        ))}
      </ul>
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.id}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">{r.label}</span>
              <span className="shrink-0 font-medium tabular">{format(totals[i]!)}</span>
            </div>
            <div className="mt-1.5 flex h-3 gap-0.5 overflow-hidden rounded-full bg-control">
              {r.values.map((v, n) => v > 0 && <span key={series[n]!.label} title={`${series[n]!.label}: ${format(v)}`} style={{ width: `${(v / top) * 100}%`, background: series[n]!.color }} />)}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
