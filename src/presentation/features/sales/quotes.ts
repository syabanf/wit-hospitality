import type { SalesWorkspace } from '@/application/sales'
import { quoteDocument, quoteUntil, type Quote, type QuoteDocument, type QuoteLine, type QuoteTemplateInput } from '@/domain/sales/quotation'
import type { Opportunity } from '@/domain/sales/model'
import { addDays } from '@/lib/dates'

export const TAX_KIND = { plus: 'Plus service and tax', included: 'Tax included' } as const
export const taxKind = (t: Pick<QuoteTemplateInput, 'taxed'>) => (t.taxed ? 'plus' : 'included')

const SAMPLE: readonly QuoteLine[] = [
  { group: 'rooms', section: '', item: 'Garden room', detail: 'Breakfast for two', qty: 10, unit: 'room', days: 2, price: 1_250_000 },
  { group: 'food', section: 'Coffee breaks', item: 'Morning coffee break', detail: '', qty: 40, unit: 'person', days: 2, price: 75_000 },
  { group: 'food', section: 'Meals', item: 'Lunch buffet', detail: 'Indonesian menu', qty: 40, unit: 'person', days: 2, price: 150_000 },
]
/** A made-up quotation that shows a template before any deal uses it. */
export const sampleDocument = (w: SalesWorkspace, template: QuoteTemplateInput): QuoteDocument => ({
  number: 'OPP-000/V1', issued: w.today, until: addDays(w.today, 14), event: 'Sample meeting', type: 'mice', from: addDays(w.today, 30), to: addDays(w.today, 32), rooms: 10, pax: 40,
  client: 'Sample client', contact: { name: 'Contact person', phone: '+62 800 0000 0000', email: 'contact@example.com' }, payment: `${w.settings.depositPct}% deposit, the rest before arrival`, preparedBy: w.me.name,
  template, quote: { templateId: '', taxed: template.taxed, lines: [...SAMPLE], discountPct: 5, notes: '', accounts: template.accounts.map((a) => a.number) },
})

/** The deal's next version as it would go out today. */
export const draftDocument = (w: SalesWorkspace, o: Opportunity, quote: Quote, template: QuoteTemplateInput) =>
  quoteDocument({ deal: o, account: w.accounts.find((a) => a.id === o.accountId), template, quote, version: o.proposals.length + 1, issued: w.today, until: quoteUntil(o, w.today), preparedBy: w.seatName(o.ownerId), depositPct: w.settings.depositPct })
