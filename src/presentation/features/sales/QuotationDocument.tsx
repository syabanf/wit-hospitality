import type { CSSProperties, ReactNode } from 'react'
import { DEAL_TYPE } from '@/domain/sales/model'
import { lineAmount, quoteBlocks, quotesRates, quoteTotals, SIDE, type ColorPair, type QuoteDocument, type QuoteLine, type Side } from '@/domain/sales/quotation'
import { shortDay, type IsoDate } from '@/lib/dates'
import { count, money, plural } from '@/lib/format'
import { cn } from '@/lib/cn'

const paint = ({ bg, text }: ColorPair): CSSProperties => ({ background: bg, color: text })
/** A client may read this next year, so the year prints too. */
const paperDay = (iso: IsoDate) => `${shortDay(iso)}, ${iso.slice(0, 4)}`
const PLACE: Record<Side, string> = { left: 'items-start text-left', center: 'items-center text-center', right: 'items-end text-right' }

/** The quotation as the client gets it: paper colours in both themes, drawn from the template. */
export function QuotationDocument({ doc }: { doc: QuoteDocument }) {
  const { template: t, quote: q } = doc
  const sums = quoteTotals(q, t)
  const accounts = t.accounts.filter((a) => q.accounts.includes(a.number))
  const facts: [string, string][] = [
    ['Event', doc.event], ['Type', DEAL_TYPE.map[doc.type]], ['Dates', `${paperDay(doc.from)} to ${paperDay(doc.to)}`],
    ['Rooms a night', doc.rooms ? count(doc.rooms) : ''], ['People', doc.pax ? count(doc.pax) : ''], ['Payment', doc.payment],
  ]
  const client: [string, string][] = [['Client', doc.client], ['Contact', doc.contact.name], ['Phone', doc.contact.phone], ['Email', doc.contact.email], ['Issued', paperDay(doc.issued)], ['Valid until', paperDay(doc.until)]]
  const footer = ([['Website', t.website], ['Phone', t.phone], ['Email', t.email], ['Office', t.officeAddress]] as const).filter(([, v]) => v.trim())
  return (
    <article className="quote-paper mx-auto w-full max-w-4xl space-y-6 rounded-card bg-white p-4 text-sm text-[#18181b] shadow-card sm:p-8 print:max-w-none print:p-0 print:shadow-none">
      <header className="overflow-hidden rounded-panel border border-[#e4e4e7]">
        <Letterhead doc={doc} />
        <div className="border-y border-[#e4e4e7] px-5 py-3 text-center" style={paint(t.colors.title)}>
          <h2 className="text-lg font-bold tracking-tight">Quotation</h2>
          <p className="font-mono text-xs">{doc.number}</p>
        </div>
        <div className="grid gap-x-8 gap-y-1.5 p-5 sm:grid-cols-2">
          {[client, facts].map((side, i) => (
            <dl key={i} className="space-y-1.5">
              {side.filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-2">
                  <dt className="text-[#52525b]">{k}</dt>
                  <dd className="min-w-0 font-medium break-words">{v}</dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
      </header>

      {quoteBlocks(q.lines, t.showGroups).map((b) => (
        <section key={b.title} aria-label={b.title || 'Lines'} className="overflow-hidden rounded-panel border border-[#e4e4e7]">
          {b.title && <h3 className="px-4 py-2 text-xs font-bold tracking-wide uppercase" style={paint(t.colors.group)}>{b.title}</h3>}
          <Lines lines={b.lines} doc={doc} />
        </section>
      ))}

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-4">
          {q.notes && <Block title="Notes"><p className="whitespace-pre-line">{q.notes}</p></Block>}
          {accounts.length > 0 && (
            <Block title="Pay to">
              <ul className="space-y-1">
                {accounts.map((a) => <li key={a.number}><span className="font-medium">{a.bank} {a.number}</span>, {a.holder}</li>)}
              </ul>
            </Block>
          )}
        </div>
        <div className="space-y-2 break-inside-avoid">
          <dl className="space-y-1.5 px-4">
            <Sum label="Subtotal" value={sums.subtotal} />
            {sums.discount > 0 && <Sum label={`Discount ${q.discountPct}%`} value={-sums.discount} />}
            {q.taxed && <><Sum label={`Service charge ${t.servicePct}%`} value={sums.service} /><Sum label={`PB1 hotel tax ${t.pb1Pct}%`} value={sums.pb1} /></>}
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-panel px-4 py-3" style={paint(t.colors.total)}>
            <span className="text-xs font-bold tracking-wide uppercase">{quotesRates(doc.type) ? 'Total of the rates' : 'Grand total'}</span>
            <span className="text-xl font-bold tabular">{money(sums.total)}</span>
          </div>
          {!q.taxed && <p className="px-4 text-xs text-[#52525b]">Prices include service charge and PB1.</p>}
        </div>
      </div>

      {t.terms.trim() && <Block title="Terms and conditions"><p className="text-xs leading-relaxed whitespace-pre-line">{t.terms.trim()}</p></Block>}

      <div className="grid grid-cols-2 gap-6 text-center break-inside-avoid">
        {([['Approved by', doc.contact.name || doc.client, doc.client], ['Prepared by', doc.preparedBy, t.companyName]] as const).map(([label, name, company]) => (
          <div key={label}>
            <p className="text-xs text-[#52525b]">{label}</p>
            <div aria-hidden className="mx-auto mt-16 max-w-52 border-b border-[#a1a1aa]" />
            <p className="mt-2 font-medium">{name}</p>
            <p className="text-xs text-[#52525b]">{company}</p>
          </div>
        ))}
      </div>

      {footer.length > 0 && (
        <dl className="space-y-0.5 border-t border-[#e4e4e7] pt-4 text-xs">
          {footer.map(([k, v]) => <div key={k} className="grid grid-cols-[5rem_1fr] gap-2"><dt className="text-[#52525b]">{k}</dt><dd className="break-words">{v}</dd></div>)}
        </dl>
      )}
    </article>
  )
}

/** Logo and company share a block when they stand on the same side. */
function Letterhead({ doc: { template: t } }: { doc: QuoteDocument }) {
  const logo = t.logo && <img src={t.logo.url} alt={`${t.companyName} logo`} className="max-h-16 max-w-44 object-contain" />
  const company = (
    <div>
      <p className="text-lg font-bold tracking-tight">{t.companyName || 'Company name'}</p>
      {[t.address, t.email, t.npwp && `NPWP ${t.npwp}`].filter(Boolean).map((v) => <p key={v} className="text-xs text-[#52525b]">{v}</p>)}
    </div>
  )
  const sides = SIDE.keys.filter((side) => side === t.companySide || (logo && side === t.logoSide))
  return (
    <div className="flex flex-wrap gap-4 p-5">
      {/* A block in the center needs both sides next to it to stay in the middle. */}
      {(sides.length > 1 && sides.includes('center') ? SIDE.keys : sides).map((side) => (
        <div key={side} className={cn('flex min-w-0 flex-1 flex-col gap-2', PLACE[side])}>
          {t.logoSide === side && logo}
          {t.companySide === side && company}
        </div>
      ))}
    </div>
  )
}

function Lines({ lines, doc: { template: t } }: { lines: readonly QuoteLine[]; doc: QuoteDocument }) {
  const cell = 'px-2 py-2 sm:px-4'
  const nights = lines.filter((l) => l.group === 'rooms').length
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs sm:table-fixed sm:text-sm">
        <colgroup>
          {['', 'sm:w-[15%]', 'sm:w-[13%]', 'sm:w-[18%]', 'sm:w-[20%]'].map((width, i) => <col key={i} className={width} />)}
        </colgroup>
        <thead style={paint(t.colors.table)}>
          <tr>
            <th scope="col" className={cell}>Item</th>
            <th scope="col" className={cn(cell, 'text-right')}>Qty</th>
            <th scope="col" className={cn(cell, 'text-right')}>{nights === lines.length ? 'Nights' : nights === 0 ? 'Days' : 'Nights or days'}</th>
            <th scope="col" className={cn(cell, 'text-right')}>Price</th>
            <th scope="col" className={cn(cell, 'text-right')}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <LineRows key={i} line={l} heading={t.showSections && l.section && l.section !== lines[i - 1]?.section ? l.section : ''} colors={i % 2 ? t.colors.rowAlt : t.colors.row} cell={cell} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function LineRows({ line: l, heading, colors, cell }: { line: QuoteLine; heading: string; colors: ColorPair; cell: string }) {
  return (
    <>
      {heading && <tr className="bg-white"><th scope="colgroup" colSpan={5} className={cn(cell, 'pb-1 text-xs font-semibold text-[#52525b]')}>{heading}</th></tr>}
      <tr style={paint(colors)} className="break-inside-avoid align-top">
        <td className={cell}><span className="font-medium">{l.item || 'Item'}</span>{l.detail && <span className="block text-xs opacity-80">{l.detail}</span>}</td>
        <td className={cn(cell, 'text-right whitespace-nowrap tabular')}>{l.unit ? plural(l.qty, l.unit) : count(l.qty)}</td>
        <td className={cn(cell, 'text-right tabular')}>{count(l.days)}</td>
        <td className={cn(cell, 'text-right whitespace-nowrap tabular')}>{money(l.price)}</td>
        <td className={cn(cell, 'text-right font-medium whitespace-nowrap tabular')}>{money(lineAmount(l))}</td>
      </tr>
    </>
  )
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3 className="mb-1.5 text-xs font-semibold text-[#52525b] uppercase">{title}</h3>
    {children}
  </section>
)
const Sum = ({ label, value }: { label: string; value: number }) => (
  <div className="flex justify-between gap-4"><dt className="text-[#52525b]">{label}</dt><dd className="font-medium tabular">{money(value)}</dd></div>
)
