import { useId, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Plus, Trash2, Upload, X } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { COLOR_PART, COLOR_PRESETS, DEFAULT_COLORS, DEFAULT_TERMS, newTemplate, readable, SIDE, type BankAccount, type ColorPair, type ColorPart, type QuoteTemplateInput, type Side } from '@/domain/sales/quotation'
import { cn } from '@/lib/cn'
import { Button } from '../../ui/Button'
import { Input, Select } from '../../ui/Field'
import { Field, Textarea } from '../../ui/Form'
import { PageBar } from '../../ui/PageBar'
import { Tabs } from '../../ui/Tabs'
import { Missing } from '../../ui/States'
import { CommandForm, NotYours, Panel, SalesPage, Toggle } from './kit'
import { QuotationDocument } from './QuotationDocument'
import { sampleDocument } from './quotes'
import { options, villaOptions, type SalesAct } from './useSales'

/** New, edit and copy (`?from=`): the form beside the document it draws. */
export default function TemplateFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const source = id ?? params.get('from')
  return (
    <SalesPage>
      {(w, act) => {
        const t = w.templates.find((x) => x.id === source)
        return (
          <>
            <PageBar fallback={id ? `/sales/templates/${id}` : '/sales/templates'} label={id ? 'Template' : 'Templates'} />
            {source && !t ? <Missing what="template" /> : !w.may('saveTemplate') ? <NotYours action="writes the quotation templates" /> : <TemplateForm key={source} w={w} act={act} id={id ?? null} start={t ? (({ id: _id, updatedBy: _by, updatedAt: _at, ...input }) => (id ? input : { ...input, name: `${input.name} copy`, isDefault: false }))(t) : fromProperty(w, w.catalog.villas[0]?.id ?? '')} />}
          </>
        )
      }}
    </SalesPage>
  )
}

/** A new template starts with what the property record knows. */
function fromProperty(w: SalesWorkspace, villaId: string): QuoteTemplateInput {
  const v = w.catalog.villas.find((x) => x.id === villaId)
  if (!v) return newTemplate(villaId)
  return { ...newTemplate(villaId, v.name), address: v.address, officeAddress: v.address, email: v.email, phone: v.phone, accounts: v.bankAccountNo ? [{ bank: v.bankName, number: v.bankAccountNo, holder: v.bankAccountName }] : [] }
}

const ACCOUNT_FIELD: Record<keyof BankAccount, string> = { bank: 'Bank', number: 'Account number', holder: 'Account holder' }

type Text = { [K in keyof QuoteTemplateInput]: QuoteTemplateInput[K] extends string ? K : never }[keyof QuoteTemplateInput]

function TemplateForm({ w, act, id, start }: { w: SalesWorkspace; act: SalesAct; id: string | null; start: QuoteTemplateInput }) {
  const navigate = useNavigate()
  const uid = useId()
  const [t, setT] = useState(start)
  const [uploading, setUploading] = useState(false)
  const [logoError, setLogoError] = useState('')
  const set = (change: Partial<QuoteTemplateInput>) => setT((now) => ({ ...now, ...change }))
  const errors = act.failed?.errors ?? {}
  const text = (name: Text, label: string, hint?: string, type = 'text') => (
    <Field label={label} htmlFor={uid + name} error={errors[name]} hint={hint}>
      <Input id={uid + name} type={type} aria-invalid={errors[name] ? true : undefined} value={t[name]} onChange={(e) => set({ [name]: e.target.value })} />
    </Field>
  )
  const area = (name: Text, label: string, rows = 2, hint?: string) => (
    <Field label={label} htmlFor={uid + name} hint={hint}>
      <Textarea id={uid + name} rows={rows} value={t[name]} onChange={(e) => set({ [name]: e.target.value })} />
    </Field>
  )
  const percent = (name: 'servicePct' | 'pb1Pct', label: string) => (
    <Field label={label} htmlFor={uid + name} error={errors[name]}>
      <Input id={uid + name} type="number" min={0} max={30} step="any" value={Number.isNaN(t[name]) ? '' : t[name]} onChange={(e) => set({ [name]: e.target.valueAsNumber })} />
    </Field>
  )
  const side = (name: 'logoSide' | 'companySide', label: string) => (
    <div>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <Tabs label={label} value={t[name]} onChange={(v) => set({ [name]: v })} options={options(SIDE.map) as { value: Side; label: string }[]} />
    </div>
  )
  async function pickLogo(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setLogoError('')
    try {
      set({ logo: await act.upload(file) })
    } catch (error) {
      setLogoError(error instanceof Error ? error.message : 'The logo did not upload. Try again.')
    } finally {
      setUploading(false)
    }
  }
  const patchAccount = (i: number, change: Partial<BankAccount>) => set({ accounts: t.accounts.map((a, n) => (n === i ? { ...a, ...change } : a)) })

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
      <CommandForm act={act} command="saveTemplate" fields={[]} submit={id ? 'Save changes' : 'Save template'} done="Template saved" input={() => ({ id, template: t })} onDone={(r) => navigate(`/sales/templates/${r.id}`, { replace: true })}>
        <Panel title="Template">
          <div className="grid gap-4 sm:grid-cols-2">
            {text('name', 'Template name')}
            <Field label="Property" htmlFor={`${uid}villa`} error={errors.villaId} hint={id ? 'Copy the template to use it at another property.' : undefined}>
              <Select id={`${uid}villa`} className="w-full" disabled={id !== null} value={t.villaId} options={villaOptions(w)} onChange={(e) => {
                const { address, officeAddress, email, phone, companyName, accounts } = fromProperty(w, e.target.value)
                set({ villaId: e.target.value, address, officeAddress, email, phone, companyName, accounts })
              }} />
            </Field>
          </div>
          <Toggle label="Default for this property" hint="New quotations start with it." checked={t.isDefault} onChange={(isDefault) => set({ isDefault })} disabled={id !== null && start.isDefault} />
        </Panel>

        <Panel title="Letterhead">
          <div className="grid gap-4 sm:grid-cols-2">
            {text('companyName', 'Company name')}
            {text('npwp', 'NPWP')}
            {text('email', 'Email', undefined, 'email')}
            <Field label="Logo" htmlFor={`${uid}logo`} error={errors.logo || logoError} hint="JPG, PNG or WebP, up to 5 MB.">
              <div className="flex min-h-12 flex-wrap items-center gap-3">
                {t.logo && <img src={t.logo.url} alt="Logo" className="h-12 max-w-32 rounded-lg bg-white object-contain" />}
                <label className={cn('inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-control px-4 text-sm font-medium focus-within:ring-2 focus-within:ring-accent', uploading && 'opacity-60')}>
                  <Upload aria-hidden className="size-4" /> {uploading ? 'Uploading' : t.logo ? 'Replace' : 'Upload'}
                  <input id={`${uid}logo`} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = '' }} />
                </label>
                {t.logo && <Button variant="ghost" size="icon-sm" aria-label="Remove the logo" onClick={() => set({ logo: null })}><X aria-hidden className="size-4" /></Button>}
              </div>
            </Field>
            <div className="sm:col-span-2">{area('address', 'Address')}</div>
            {side('logoSide', 'Logo position')}
            {side('companySide', 'Company position')}
          </div>
        </Panel>

        <Panel title="Contact lines at the foot">
          <div className="grid gap-4 sm:grid-cols-2">
            {text('website', 'Website or Instagram')}
            {text('phone', 'Phone or WhatsApp')}
            <div className="sm:col-span-2">{area('officeAddress', 'Office address', 2, 'An empty line does not print.')}</div>
          </div>
        </Panel>

        <Panel title="Lines and tax">
          <Toggle label="Group headings" hint="Rooms, Function space, Food and beverage." checked={t.showGroups} onChange={(showGroups) => set({ showGroups })} />
          <Toggle label="Section headings" hint="A second heading inside a group, such as Coffee breaks." checked={t.showSections} onChange={(showSections) => set({ showSections })} />
          <Toggle label="Add service and tax on top" hint="Off, the prices include both." checked={t.taxed} onChange={(taxed) => set({ taxed })} />
          {t.taxed && <div className="mt-3 grid gap-4 sm:grid-cols-2">{percent('servicePct', 'Service charge %')}{percent('pb1Pct', 'PB1 hotel tax %')}</div>}
        </Panel>

        <Panel title="Colours" action={<Button size="sm" variant="soft" onClick={() => set({ colors: structuredClone(DEFAULT_COLORS) })}>Use the defaults</Button>}>
          {errors.colors && <p role="alert" className="mb-3 text-sm font-medium text-danger">{errors.colors}</p>}
          <ul className="divide-y divide-line">
            {COLOR_PART.keys.map((part) => <ColorRow key={part} part={part} pair={t.colors[part]} onChange={(pair) => set({ colors: { ...t.colors, [part]: pair } })} />)}
          </ul>
        </Panel>

        <Panel title="Terms and conditions" action={<Button size="sm" variant="soft" onClick={() => set({ terms: DEFAULT_TERMS })}>Fill default terms</Button>}>
          {area('terms', 'Text on the document', 12)}
        </Panel>

        <Panel title="Bank accounts">
          {errors.accounts && <p role="alert" className="mb-3 text-sm font-medium text-danger">{errors.accounts}</p>}
          <div className="space-y-3">
            {t.accounts.map((a, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-2 lg:grid-cols-[1fr_1.4fr_1.6fr_auto] xl:grid-cols-[1fr_auto]">
                {(Object.keys(ACCOUNT_FIELD) as (keyof BankAccount)[]).map((k) => (
                  <Input key={k} className="col-start-1 lg:col-start-auto xl:col-start-1" aria-label={`${ACCOUNT_FIELD[k]}, account ${i + 1}`} placeholder={ACCOUNT_FIELD[k]} value={a[k]} onChange={(e) => patchAccount(i, { [k]: e.target.value })} />
                ))}
                <Button variant="ghost" size="icon" className="col-start-2 row-start-1 lg:col-start-auto lg:row-start-auto xl:col-start-2 xl:row-start-1" aria-label={`Remove account ${i + 1}`} onClick={() => set({ accounts: t.accounts.filter((_, n) => n !== i) })}><Trash2 aria-hidden className="size-4" /></Button>
              </div>
            ))}
            <Button size="sm" variant="card" onClick={() => set({ accounts: [...t.accounts, { bank: '', number: '', holder: '' }] })}><Plus aria-hidden className="size-4" /> Add account</Button>
          </div>
        </Panel>
      </CommandForm>
      <section aria-label="Live preview" className="min-w-0 space-y-3 xl:sticky xl:top-0 xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto">
        <p className="text-sm text-muted">Live preview with sample lines</p>
        {/* Half a screen is narrower than a page, so the page shrinks to fit. */}
        <div className="xl:[zoom:0.62]"><QuotationDocument doc={sampleDocument(w, t)} /></div>
      </section>
    </div>
  )
}

function ColorRow({ part, pair, onChange }: { part: ColorPart; pair: ColorPair; onChange: (p: ColorPair) => void }) {
  const name = COLOR_PART.map[part]
  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="min-w-36 rounded-lg border border-line px-3 py-1.5 text-sm font-medium" style={{ background: pair.bg, color: pair.text }}>{name}</span>
        {(['bg', 'text'] as const).map((k) => (
          <label key={k} className="flex items-center gap-2 text-xs text-muted">
            <input type="color" value={pair[k]} onChange={(e) => onChange({ ...pair, [k]: e.target.value })} aria-label={`${name}, ${k === 'bg' ? 'background' : 'text'}`} className="h-8 w-10 cursor-pointer rounded-md border border-line bg-card p-0.5" />
            {k === 'bg' ? 'Background' : 'Text'}
          </label>
        ))}
        {!readable(pair) && <span className="text-xs font-medium text-danger">Hard to read</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {COLOR_PRESETS.map((p) => (
          <button key={p.name} type="button" title={p.name} aria-label={`${name}: ${p.name}`} aria-pressed={p.bg === pair.bg && p.text === pair.text} onClick={() => onChange({ bg: p.bg, text: p.text })} className="size-8 cursor-pointer rounded-full border border-line-strong text-xs font-bold aria-pressed:ring-2 aria-pressed:ring-accent" style={{ background: p.bg, color: p.text }}>A</button>
        ))}
      </div>
    </li>
  )
}
