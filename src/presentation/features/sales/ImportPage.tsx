import { useState } from 'react'
import { Link } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { leadErrors, type LeadInput } from '@/domain/sales/commands'
import { parseCsv } from '@/domain/sales/figures'
import { METRIC, SEGMENT, type Target } from '@/domain/sales/model'
import { duplicatesOf } from '@/domain/sales/rules'
import { toCsv } from '@/lib/csv'
import { count, money, plural } from '@/lib/format'
import { readXlsx } from '@/lib/xlsx'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { DataTable } from '../../ui/DataTable'
import { Input, Select } from '../../ui/Field'
import { Field } from '../../ui/Form'
import { EmptyState } from '../../ui/States'
import { StatTile } from '../../ui/StatTile'
import { Steps, type Step } from '../../ui/Steps'
import { Panel, SalesPage } from './kit'
import { useFilters, type SalesAct } from './useSales'

interface Column {
  key: string
  label: string
  need: boolean
  /** Other headers people use. */
  also: readonly string[]
}
interface Row {
  line: number
  name: string
  /** What the row turns into, for the preview. */
  values: string
  issues: string[]
  /** The account on file it repeats. */
  known: { id: string; name: string } | null
  record: LeadInput | Target
}
type Cells = (key: string) => string
const plain = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '')
const col = (key: string, label: string, need: boolean, ...also: string[]): Column => ({ key, label, need, also })

const TYPES = {
  accounts: {
    label: 'Accounts',
    after: '/sales/accounts?status=new',
    columns: [
      col('name', 'Company name', true, 'company', 'account', 'perusahaan', 'nama perusahaan'), col('segment', 'Account type', false, 'segment', 'type', 'tipe'), col('city', 'City', true, 'kota'), col('npwp', 'NPWP', false, 'tax id'),
      col('contactName', 'Contact name', true, 'contact', 'pic', 'nama kontak'), col('contactPosition', 'Position', true, 'title', 'jabatan'), col('email', 'Email', false, 'e-mail'), col('phone', 'Phone', false, 'telephone', 'mobile', 'whatsapp', 'telepon'),
      col('villaId', 'Property', true, 'villa', 'hotel', 'properti'), col('enquiry', 'First enquiry', false, 'notes', 'catatan'),
    ],
    check: checkAccounts,
  },
  budget: {
    label: 'Targets and budget',
    after: '/sales/targets',
    columns: [col('month', 'Month', true, 'bulan', 'period'), col('villaId', 'Property', false, 'villa', 'hotel', 'properti'), col('seat', 'Salesperson', false, 'sales', 'owner'), col('segment', 'Segment', false, 'segmen'), col('metric', 'Metric', true, 'metrik'), col('amount', 'Amount', true, 'target', 'budget', 'value', 'nilai')],
    check: checkBudget,
  },
} as const
type Type = keyof typeof TYPES
const STEPS = ['Upload', 'Map', 'Validate', 'Preview', 'Commit', 'Results'] as const
const MAX_BYTES = 2_000_000

/** S34: accounts or targets from a spreadsheet, checked line by line before anything is saved. */
export default function ImportPage() {
  return <SalesPage>{(w, act) => (w.may('importLeads') ? <Import w={w} act={act} /> : <EmptyState title="For the sales admin">Only an administrator imports sheets.</EmptyState>)}</SalesPage>
}

function Import({ w, act }: { w: SalesWorkspace; act: SalesAct }) {
  const f = useFilters()
  const type: Type = f.get('type') === 'budget' ? 'budget' : 'accounts'
  const { columns, check, label, after } = TYPES[type]
  const [sheet, setSheet] = useState<{ file: string; headers: string[]; rows: string[][] } | null>(null)
  const [map, setMap] = useState<Record<string, number | undefined>>({})
  const [stage, setStage] = useState(0)
  const [problem, setProblem] = useState('')
  const [policy, setPolicy] = useState<'skip' | 'review'>('skip')
  const [filter, setFilter] = useState('')
  const [sure, setSure] = useState(false)
  // The rows as checked before the commit: afterwards every one of them is on file.
  const [result, setResult] = useState<{ summary: string; rows: Row[] } | null>(null)

  async function open(file: File | undefined) {
    setProblem('')
    if (!file) return
    if (file.size > MAX_BYTES) return setProblem('The file is over 2 MB. Split it into smaller files.')
    try {
      const [headers = [], ...rows] = /\.xlsx$/i.test(file.name) ? await readXlsx(await file.arrayBuffer()) : parseCsv(await file.text())
      if (rows.length === 0) return setProblem('The first sheet has no rows under its header.')
      setSheet({ file: file.name, headers, rows })
      setMap(Object.fromEntries(columns.map((c) => [c.key, headers.findIndex((h) => [c.label, c.key, ...c.also].some((x) => plain(x) === plain(h)))]).map(([k, i]) => [k, Number(i) >= 0 ? Number(i) : undefined])))
      setStage(1)
    } catch {
      setProblem('The file does not open as a workbook. Save it again as .xlsx or .csv.')
    }
  }
  function restart() {
    setSheet(null)
    setResult(null)
    setSure(false)
    setStage(0)
  }

  const rows = result?.rows ?? (stage < 2 || !sheet ? [] : check(sheet.rows.map((cells) => (key) => (map[key] === undefined ? '' : (cells[map[key]!] ?? ''))), w))
  const good = rows.filter((r) => r.issues.length === 0 && !r.known)
  const known = rows.filter((r) => r.known)
  const wrong = rows.filter((r) => r.issues.length > 0 && !r.known)
  const steps: Step[] = STEPS.map((s, i) => ({ id: s, label: s, state: i < stage || result ? 'done' : i === stage ? 'current' : 'upcoming' }))
  const missing = columns.filter((c) => c.need && map[c.key] === undefined)
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(toCsv(columns.map((c) => c.label), []))}`
  const problems = `data:text/csv;charset=utf-8,${encodeURIComponent(toCsv(['Line', 'Name', 'Problem'], [...known, ...wrong].map((r) => [r.line, r.name, [...r.issues, ...(r.known ? [`On file as ${r.known.name}`] : [])].join(' ')])))}`
  const shown = rows.filter((r) => !filter || (filter === 'ready' ? good : filter === 'known' ? known : wrong).includes(r))

  async function commit() {
    const r = type === 'accounts' ? await act.run('importLeads', { rows: good.map((x) => x.record as LeadInput) }, 'Accounts imported', 'import') : await act.run('saveTargets', { targets: good.map((x) => x.record as Target) }, 'Targets imported', 'import')
    if (!r) return
    setResult({ summary: r.summary, rows })
    setStage(5)
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
      <Panel title="Import a sheet" className="self-start">
        <Steps label="Import" steps={steps} />
      </Panel>
      {stage === 0 && (
        <Panel title="Upload" action={<a href={template} download={`${type}-template.csv`} className={buttonStyles({ variant: 'card', size: 'sm' })}>Download template</a>}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Data type" htmlFor="import-type">
              <Select id="import-type" className="w-full" value={type} options={(Object.keys(TYPES) as Type[]).map((t) => ({ value: t, label: TYPES[t].label }))} onChange={(e) => f.set({ type: e.target.value === 'accounts' ? '' : e.target.value })} />
            </Field>
            <Field label="File" htmlFor="import-file" hint="Excel (.xlsx) or CSV, up to 2 MB. The first row holds the column names.">
              <Input id="import-file" type="file" accept=".xlsx,.csv,text/csv" className="h-auto py-3" onChange={(e) => void open(e.target.files?.[0])} />
            </Field>
          </div>
          {problem && <p role="alert" className="mt-3 text-sm font-medium text-danger">{problem}</p>}
        </Panel>
      )}
      {stage === 1 && sheet && (
        <Panel title={`${sheet.file}, ${plural(sheet.rows.length, 'row')}`}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {columns.map((c) => (
              <Field key={c.key} label={`${c.label}${c.need ? '' : ' (optional)'}`} htmlFor={`map-${c.key}`} hint={map[c.key] === undefined ? undefined : `First row: ${sheet.rows[0]?.[map[c.key]!] || 'empty'}`}>
                <Select id={`map-${c.key}`} className="w-full" value={map[c.key] === undefined ? '' : String(map[c.key])} options={[{ value: '', label: 'Not in the file' }, ...sheet.headers.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` }))]} onChange={(e) => setMap({ ...map, [c.key]: e.target.value === '' ? undefined : Number(e.target.value) })} />
              </Field>
            ))}
          </div>
          {missing.length > 0 && <p className="mt-4 text-sm text-warning">Still to match: {missing.map((c) => c.label).join(', ')}.</p>}
          <div className="mt-5 flex gap-2">
            <Button variant="soft" onClick={restart}>Pick another file</Button>
            <Button variant="accent" disabled={missing.length > 0} onClick={() => setStage(2)}>Validate file</Button>
          </div>
        </Panel>
      )}
      {(stage === 2 || stage === 3) && (
        <Panel title={stage === 2 ? 'Validate' : 'Preview'} action={good.length < rows.length && <a href={problems} download="import-problems.csv" className={buttonStyles({ variant: 'card', size: 'sm' })}>Download errors</a>}>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Rows" value={rows.length} active={!filter} onClick={() => setFilter('')} />
            <StatTile label="Valid" value={good.length} active={filter === 'ready'} onClick={() => setFilter('ready')} />
            <StatTile label="Duplicate" value={known.length} active={filter === 'known'} onClick={() => setFilter('known')} />
            <StatTile label="Invalid" value={wrong.length} active={filter === 'wrong'} onClick={() => setFilter('wrong')} />
          </div>
          {stage === 2 && type === 'accounts' && (
            <div className="mb-4 max-w-md">
              <Field label="Companies already on file" htmlFor="import-policy" hint="Nothing overwrites an account. A manager merges two records from Dormant and duplicates.">
                <Select id="import-policy" className="w-full" value={policy} options={[{ value: 'skip', label: 'Skip them' }, { value: 'review', label: 'List them for review after the import' }]} onChange={(e) => setPolicy(e.target.value as 'skip' | 'review')} />
              </Field>
            </div>
          )}
          <p className="mb-4 text-sm text-muted">Nothing is saved yet.</p>
          <DataTable
            label={stage === 2 ? 'Checked rows' : 'Rows as they will be saved'}
            rows={stage === 2 ? shown : shown.filter((r) => good.includes(r) || filter !== '')}
            rowKey={(r) => String(r.line)}
            columns={[
              { key: 'line', header: 'Row', cell: (r) => r.line },
              { key: 'name', header: type === 'accounts' ? 'Company' : 'Target for', cell: (r) => <span className="font-medium">{r.name || 'Empty'}</span> },
              { key: 'values', header: 'Saved as', cell: (r) => r.values },
              { key: 'issue', header: 'Issue', cell: (r) => (r.known ? <>On file as {r.known.id ? <Link to={`/sales/accounts/${r.known.id}`} className="text-accent-text hover:underline">{r.known.name}</Link> : r.known.name}</> : r.issues.join(' ') || 'None') },
              { key: 'state', header: 'Action', cell: (r) => (r.known ? <Tag tone="warning">{policy === 'review' ? 'Review' : 'Skip'}</Tag> : r.issues.length > 0 ? <Tag tone="accent">Fix the file</Tag> : <Tag tone="success">Import</Tag>) },
            ]}
          />
          <div className="mt-5 flex gap-2">
            <Button variant="soft" onClick={() => setStage(stage - 1)}>Back</Button>
            <Button variant="accent" disabled={good.length === 0} onClick={() => setStage(stage + 1)}>{stage === 2 ? 'Preview' : 'Continue to commit'}</Button>
          </div>
        </Panel>
      )}
      {stage === 4 && (
        <Panel title="Commit">
          <p className="text-sm">{plural(good.length, 'row')} will be saved from {sheet?.file}. {known.length > 0 && `${known.length} already on file stay out. `}{wrong.length > 0 && `${wrong.length} with a problem stay out.`}</p>
          <label className="mt-4 flex min-h-11 items-center gap-3 text-sm font-medium">
            <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="size-4 accent-(--color-accent-strong)" />
            I have checked the preview
          </label>
          <div className="mt-4 flex gap-2">
            <Button variant="soft" onClick={() => setStage(3)}>Back</Button>
            <Button variant="accent" disabled={!sure} loading={act.busy === 'import'} onClick={() => void commit()}>Commit valid rows</Button>
          </div>
        </Panel>
      )}
      {stage === 5 && result && (
        <Panel title="Results">
          <p className="mb-4 text-sm">{result.summary}. {type === 'accounts' && 'A Sales Manager assigns an owner to each one.'}</p>
          {policy === 'review' && known.length > 0 && (
            <div className="mb-4">
              <p className="mb-2 text-sm font-medium">To review against the account on file</p>
              <ul className="space-y-1 text-sm">{known.map((r) => <li key={r.line}>Row {r.line}, {r.name}: {r.known!.id ? <Link to={`/sales/accounts/${r.known!.id}`} className="text-accent-text hover:underline">{r.known!.name}</Link> : r.known!.name}</li>)}</ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Link to={after} className={buttonStyles({ variant: 'accent' })}>Open {label.toLowerCase()}</Link>
            {good.length < rows.length && <a href={problems} download="import-problems.csv" className={buttonStyles({ variant: 'card' })}>Download errors</a>}
            <Button variant="soft" onClick={restart}>Import another file</Button>
          </div>
        </Panel>
      )}
    </div>
  )
}

const villaOf = (w: SalesWorkspace, name: string) => w.catalog.villas.find((v) => plain(v.name) === plain(name))
const segmentOf = (name: string) => SEGMENT.keys.find((s) => plain(s) === plain(name) || plain(SEGMENT.map[s]) === plain(name))

/** Sheet rows as leads, with what is wrong in each; a name the sheet repeats counts as on file. */
function checkAccounts(sheet: readonly Cells[], w: SalesWorkspace): Row[] {
  const seen = new Set<string>()
  return sheet.map((get, i) => {
    const segment = segmentOf(get('segment'))
    const lead: LeadInput = {
      name: get('name'), city: get('city'), npwp: get('npwp'), contactName: get('contactName'), contactPosition: get('contactPosition'), email: get('email'), phone: get('phone'), enquiry: get('enquiry'),
      segment: segment ?? 'corporate', villaId: villaOf(w, get('villaId'))?.id ?? '', source: 'Import', birthday: null,
    }
    const issues = Object.values(leadErrors(lead)).filter((e): e is string => Boolean(e)).map((e) => (e === 'Pick the main property.' ? `No property is called “${get('villaId')}”.` : e))
    if (get('segment') && !segment) issues.push(`“${get('segment')}” is no account type.`)
    const key = plain(lead.name)
    const twice = key !== '' && seen.has(key)
    seen.add(key)
    const match = duplicatesOf(lead, w.accounts)[0]?.account
    return { line: i + 2, name: lead.name, values: [SEGMENT.map[lead.segment], lead.city, lead.contactName, lead.villaId && w.villaName(lead.villaId)].filter(Boolean).join(', '), record: lead, issues, known: twice ? { id: '', name: 'an earlier row' } : match ? { id: match.id, name: match.name } : null }
  })
}

/** Excel keeps a date as a day count; a month may also come as 2027-01 or 2027-01-31. */
function monthOf(value: string): string {
  if (/^\d{4}-\d{2}/.test(value)) return value.slice(0, 7)
  const days = Number(value)
  return days > 30_000 && days < 80_000 ? new Date(Date.UTC(1899, 11, 30) + days * 86_400_000).toISOString().slice(0, 7) : ''
}

function checkBudget(sheet: readonly Cells[], w: SalesWorkspace): Row[] {
  const seen = new Set<string>()
  return sheet.map((get, i) => {
    const [villa, seat, segment] = [villaOf(w, get('villaId')), w.seats.find((s) => plain(s.name) === plain(get('seat'))), segmentOf(get('segment'))]
    const metric = METRIC.keys.find((m) => plain(m) === plain(get('metric')) || plain(METRIC.map[m]) === plain(get('metric')))
    const amount = Number(get('amount').replace(/[^\d-]/g, '') || NaN)
    const target: Target = { month: monthOf(get('month')), seatId: seat?.id ?? '', metric: metric ?? 'revenue', amount, villaId: villa?.id ?? '', segment: segment ?? '' }
    const key = [target.month, target.seatId, metric, target.villaId, target.segment].join('|')
    const issues = [
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(target.month) && 'Write the month as 2027-01.',
      get('villaId') && !villa && `No property is called “${get('villaId')}”.`,
      get('seat') && !seat && `Nobody in the team is called “${get('seat')}”.`,
      !get('seat') && !villa && 'A row needs a salesperson or a property.',
      get('segment') && !segment && `“${get('segment')}” is no segment.`,
      !metric && `Use one of: ${METRIC.keys.map((m) => METRIC.map[m]).join(', ')}.`,
      !(amount >= 0) && 'Enter an amount of zero or more.',
      seen.has(key) && 'An earlier row sets the same target.',
    ].filter((x): x is string => Boolean(x))
    seen.add(key)
    return { line: i + 2, name: seat?.name ?? (villa ? `${villa.name}, budget` : ''), values: [target.month, metric && METRIC.map[metric], amount >= 0 && (metric === 'revenue' ? money(amount) : count(amount)), segment && SEGMENT.map[segment]].filter(Boolean).join(', '), issues, known: null, record: target }
  })
}
