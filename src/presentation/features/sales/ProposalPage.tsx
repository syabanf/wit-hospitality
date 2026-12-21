import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Plus, Printer, Trash2 } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { STAGE, type Opportunity } from '@/domain/sales/model'
import { discountIssue, LINE_GROUP, lineAmount, pickTemplate, quotesRates, type LineGroup, type Quote, type QuoteLine } from '@/domain/sales/quotation'
import { proposalBlocker } from '@/domain/sales/rules'
import { daysBetween } from '@/lib/dates'
import { money } from '@/lib/format'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Input, Select } from '../../ui/Field'
import { Field, Textarea } from '../../ui/Form'
import { PageBar } from '../../ui/PageBar'
import { EmptyState, Missing } from '../../ui/States'
import { CommandForm, Panel, SalesPage, Toggle } from './kit'
import { QuotationDocument } from './QuotationDocument'
import { draftDocument } from './quotes'
import { options, roomTypeOptions, useFilters, type SalesAct } from './useSales'

/** S12: the quotation of a deal. The draft is edited here; `?version=` opens one that went out. */
export default function ProposalPage() {
  const { id = '' } = useParams()
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const o = w.opportunities.find((x) => x.id === id)
        const sent = o?.proposals.find((p) => String(p.version) === f.get('version'))?.document
        if (!o) return <><PageBar fallback="/sales/pipeline" label="Pipeline" /><Missing what="deal" /></>
        if (!f.get('version')) return <Editor key={o.id} w={w} act={act} o={o} />
        return <><Bar id={o.id} print={Boolean(sent)} />{sent ? <QuotationDocument doc={sent} /> : <EmptyState title="No document">This version went out as a file of its own.</EmptyState>}</>
      }}
    </SalesPage>
  )
}

const Bar = ({ id, print }: { id: string; print: boolean }) => (
  <div className="print:hidden">
    <PageBar fallback={`/sales/pipeline/${id}?tab=proposal`} label="Proposal" actions={print && <Button variant="accent" onClick={() => window.print()}><Printer aria-hidden className="size-4" /> Print or save PDF</Button>} />
  </div>
)

const EMPTY: QuoteLine = { group: 'rooms', section: '', item: '', detail: '', qty: 1, unit: '', days: 1, price: 0 }

/** The first draft: the property's default template and the rooms of the deal at the agreed rate. */
function firstQuote(w: SalesWorkspace, o: Opportunity): Quote | null {
  const t = pickTemplate(w.templates, o.villaId)
  if (!t) return null
  const nights = quotesRates(o.type) ? 1 : Math.max(1, daysBetween(o.from, o.to))
  const room: QuoteLine = { ...EMPTY, item: roomTypeOptions(w, o.villaId)[0]?.label ?? '', detail: o.terms?.inclusions ?? '', qty: o.rooms || 1, unit: 'room', days: nights, price: o.terms?.rate ?? 0 }
  return { templateId: t.id, taxed: t.taxed, lines: [room], discountPct: o.discount?.status === 'approved' ? o.discount.pct : 0, notes: '', accounts: t.accounts.map((a) => a.number) }
}

function Editor({ w, act, o }: { w: SalesWorkspace; act: SalesAct; o: Opportunity }) {
  const [q, setQ] = useState(() => o.quote ?? firstQuote(w, o))
  const template = w.templates.find((t) => t.id === q?.templateId && t.villaId === o.villaId) ?? pickTemplate(w.templates, o.villaId)
  if (!q || !template)
    return (
      <>
        <Bar id={o.id} print={false} />
        <EmptyState title="No quotation template yet" action={w.may('saveTemplate') ? <Link to="/sales/templates/new" className={buttonStyles({ variant: 'accent' })}>Add a template</Link> : undefined}>
          {`${w.villaName(o.villaId)} needs one before you can write a quotation.`}
        </EmptyState>
      </>
    )
  const quote = { ...q, templateId: template.id }
  const own = w.templates.filter((t) => t.villaId === o.villaId)
  const set = (change: Partial<Quote>) => setQ({ ...quote, ...change })
  const switchTo = (id: string) => {
    const t = own.find((x) => x.id === id)!
    set({ templateId: id, taxed: t.taxed, accounts: t.accounts.map((a) => a.number) })
  }
  /** The switch follows the letterhead: it moves to the property's template with that tax setting, when there is one. */
  const setTaxed = (taxed: boolean) => {
    const t = pickTemplate(own, o.villaId, taxed)
    if (t && template.taxed !== taxed) switchTo(t.id)
    else set({ taxed })
  }
  const patch = (i: number, change: Partial<QuoteLine>) => set({ lines: quote.lines.map((l, n) => (n === i ? { ...l, ...change } : l)) })
  const open = o.stage === 'prospect' || o.stage === 'proposal' || o.stage === 'negotiation'
  const dirty = JSON.stringify(quote) !== JSON.stringify(o.quote)
  const blocked = proposalBlocker(o, w.groups)
  const issue = discountIssue(o, quote.discountPct, w.settings.discountLimitPct)
  const errors = act.failed?.errors ?? {}
  const doc = <QuotationDocument doc={draftDocument(w, o, quote, template)} />
  if (!open || !w.may('saveQuote'))
    return (
      <div className="space-y-4">
        <Bar id={o.id} print={o.quote !== null && !blocked && !issue} />
        <p className="text-sm text-muted print:hidden">{open ? 'You can read this quotation.' : `The deal is ${STAGE.map[o.stage].toLowerCase()}, so its quotation is closed.`}</p>
        {o.quote ? doc : <EmptyState title="No quotation">Nobody wrote one in the console for this deal.</EmptyState>}
      </div>
    )
  // Paper leaves the building, so it only takes what is saved and cleared to send.
  const ready = !dirty && !blocked && !issue
  return (
    <div className="space-y-4">
      <Bar id={o.id} print={ready} />
      <div className="space-y-4 print:hidden">
        {blocked && <p role="status" className="rounded-card bg-warning-soft p-4 text-sm">{`You can write the quotation now. It cannot go out yet: ${blocked}`}</p>}
        {issue && <p role="status" className="rounded-card bg-warning-soft p-4 text-sm">{issue}</p>}
        <CommandForm act={act} command="saveQuote" fields={[]} submit="Save quotation" done="Quotation saved" input={() => ({ id: o.id, quote })}>
          <Panel title="Template">
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <Field label="Template" htmlFor="quote-template" error={errors.templateId} hint={`Templates of ${w.villaName(o.villaId)}.`}>
                <Select id="quote-template" className="w-full" value={template.id} options={own.map((t) => ({ value: t.id, label: t.isDefault ? `${t.name} (default)` : t.name }))} onChange={(e) => switchTo(e.target.value)} />
              </Field>
              <Toggle className="sm:pt-8" label="Add service and tax on top" hint="Off, the prices include both." checked={quote.taxed} onChange={setTaxed} />
            </div>
          </Panel>
          <Panel title="Lines">
            {errors.lines && <p role="alert" className="mb-3 text-sm font-medium text-danger">{errors.lines}</p>}
            <ol className="space-y-3">
              {quote.lines.map((l, i) => <LineFields key={i} line={l} n={i + 1} sections={template.showSections} onChange={(c) => patch(i, c)} onRemove={quote.lines.length > 1 ? () => set({ lines: quote.lines.filter((_, x) => x !== i) }) : undefined} />)}
            </ol>
            <Button size="sm" variant="card" className="mt-3" onClick={() => set({ lines: [...quote.lines, { ...EMPTY, group: quote.lines.at(-1)?.group ?? 'rooms' }] })}><Plus aria-hidden className="size-4" /> Add line</Button>
          </Panel>
          <Panel title="Discount, notes and payment">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Discount %" htmlFor="quote-discount" error={errors.discountPct} hint={`Above ${w.settings.discountLimitPct}% the DOSM decides, under Negotiation.`}>
                <Input id="quote-discount" type="number" min={0} max={100} step="any" value={Number.isNaN(quote.discountPct) ? '' : quote.discountPct} onChange={(e) => set({ discountPct: e.target.valueAsNumber })} />
              </Field>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Bank accounts to print</legend>
                {template.accounts.length === 0 && <p className="text-sm text-muted">The template has none.</p>}
                {template.accounts.map((a) => (
                  <label key={a.number} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
                    <input type="checkbox" className="size-4 accent-(--color-accent-strong)" checked={quote.accounts.includes(a.number)} onChange={(e) => set({ accounts: e.target.checked ? [...quote.accounts, a.number] : quote.accounts.filter((n) => n !== a.number) })} />
                    {a.bank} {a.number}, {a.holder}
                  </label>
                ))}
              </fieldset>
              <Field label="Notes for the client" htmlFor="quote-notes" className="sm:col-span-2">
                <Textarea id="quote-notes" value={quote.notes} onChange={(e) => set({ notes: e.target.value })} />
              </Field>
            </div>
          </Panel>
        </CommandForm>
        {ready && <p className="text-sm text-muted">Saved. Print it for the client, then <Link to={`/sales/pipeline/${o.id}?tab=proposal`} className="font-medium text-accent-text hover:underline">record it as sent</Link>.</p>}
        {dirty && o.quote && <p className="text-sm text-muted">The preview shows changes you have not saved. Save it to print.</p>}
      </div>
      <div className={ready ? undefined : 'print:hidden'}>{doc}</div>
    </div>
  )
}

function LineFields({ line: l, n, sections, onChange, onRemove }: { line: QuoteLine; n: number; sections: boolean; onChange: (c: Partial<QuoteLine>) => void; onRemove?: () => void }) {
  const text = (name: 'item' | 'detail' | 'unit' | 'section', label: string, className?: string) => <Input className={className} aria-label={`${label}, line ${n}`} placeholder={label} value={l[name]} onChange={(e) => onChange({ [name]: e.target.value })} />
  const number = (name: 'qty' | 'days' | 'price', label: string) => (
    <label className="min-w-0 text-xs text-muted">
      <span className="mb-1 block">{label}</span>
      <Input type="number" min={0} step="any" aria-label={`${label}, line ${n}`} value={Number.isNaN(l[name]) ? '' : l[name]} onChange={(e) => onChange({ [name]: e.target.valueAsNumber })} />
    </label>
  )
  return (
    <li className="space-y-2 rounded-panel bg-raised p-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1.4fr_1.6fr]">
        <Select aria-label={`Group, line ${n}`} className="w-full" value={l.group} options={options(LINE_GROUP.map)} onChange={(e) => onChange({ group: e.target.value as LineGroup })} />
        {text('item', 'Item')}
        {text('detail', 'Detail', 'sm:col-span-2 lg:col-span-1')}
      </div>
      <div className="grid grid-cols-2 items-end gap-2 lg:grid-cols-[1fr_1fr_1fr_1.4fr_auto]">
        {number('qty', 'Quantity')}
        <label className="min-w-0 text-xs text-muted"><span className="mb-1 block">Unit</span>{text('unit', 'room, person')}</label>
        {number('days', 'Nights or days')}
        {number('price', 'Price')}
        <div className="col-span-2 flex min-h-12 items-center justify-between gap-2 lg:col-span-1 lg:min-w-40 lg:justify-end">
          <span className="text-sm font-medium tabular">{money(lineAmount(l) || 0)}</span>
          {onRemove && <Button size="icon" variant="ghost" aria-label={`Remove line ${n}`} onClick={onRemove}><Trash2 aria-hidden className="size-4" /></Button>}
        </div>
      </div>
      {sections && text('section', 'Section heading, optional')}
    </li>
  )
}
