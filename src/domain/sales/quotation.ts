import { addDays, type IsoDate } from '@/lib/dates'
import type { Attachment } from '../attachment'
import { roundHalfUp } from '../tax'
import { badEmail, short, whole, type Errors } from './checks'
import { labels, type DealType, type Opportunity, type SalesAccount } from './model'

/** What a quotation sells, in the order the document prints it. */
export const LINE_GROUP = labels({ rooms: 'Rooms', venue: 'Function space', food: 'Food and beverage', equipment: 'Equipment and decoration', other: 'Transport and other' })
export type LineGroup = keyof typeof LINE_GROUP.map

export interface QuoteLine {
  group: LineGroup
  /** A heading inside the group, "Coffee breaks"; the template decides whether it prints. */
  section: string
  item: string
  detail: string
  qty: number
  unit: string
  /** Nights or days; 1 for something sold once. */
  days: number
  price: number
}

export interface BankAccount {
  bank: string
  number: string
  holder: string
}

export const SIDE = labels({ left: 'Left', center: 'Center', right: 'Right' })
export type Side = keyof typeof SIDE.map

/** The coloured parts of the document: a background and the text on it. */
export const COLOR_PART = labels({ title: 'Title bar', group: 'Group heading', table: 'Table heading', row: 'Row', rowAlt: 'Every second row', total: 'Grand total' })
export type ColorPart = keyof typeof COLOR_PART.map
export interface ColorPair {
  bg: string
  text: string
}

export interface QuoteTemplateInput {
  villaId: string
  name: string
  isDefault: boolean
  /** The letterhead. */
  companyName: string
  npwp: string
  address: string
  email: string
  logo: Attachment | null
  logoSide: Side
  companySide: Side
  /** The contact lines at the foot of the page. */
  website: string
  phone: string
  officeAddress: string
  showGroups: boolean
  showSections: boolean
  /** On, service and PB1 go on top of the prices; off, the prices include them. */
  taxed: boolean
  servicePct: number
  pb1Pct: number
  colors: Record<ColorPart, ColorPair>
  terms: string
  accounts: BankAccount[]
}
export interface QuoteTemplate extends QuoteTemplateInput {
  id: string
  updatedBy: string
  updatedAt: string
}

/** The draft a deal carries until it is sent. */
export interface Quote {
  templateId: string
  taxed: boolean
  lines: QuoteLine[]
  discountPct: number
  notes: string
  /** Account numbers from the template that print on this quotation. */
  accounts: string[]
}

/** Everything the page prints. A sent version keeps its own copy, so later template changes leave it alone. */
export interface QuoteDocument {
  number: string
  issued: IsoDate
  until: IsoDate
  event: string
  type: DealType
  from: IsoDate
  to: IsoDate
  rooms: number
  pax: number
  client: string
  contact: { name: string; phone: string; email: string }
  payment: string
  preparedBy: string
  template: QuoteTemplateInput
  quote: Quote
}

/** Pairs that read well: every one passes 4.5:1. */
export const COLOR_PRESETS: readonly (ColorPair & { name: string })[] = [
  { name: 'WIT red', bg: '#c9141b', text: '#ffffff' },
  { name: 'Ink', bg: '#101112', text: '#ffffff' },
  { name: 'Ocean', bg: '#0c4a6e', text: '#ffffff' },
  { name: 'Forest', bg: '#064e3b', text: '#ffffff' },
  { name: 'White', bg: '#ffffff', text: '#18181b' },
  { name: 'Grey', bg: '#f4f4f5', text: '#52525b' },
  { name: 'Stone', bg: '#f5f5f4', text: '#44403c' },
  { name: 'Sky', bg: '#e0f2fe', text: '#0c4a6e' },
  { name: 'Violet', bg: '#ede9fe', text: '#4c1d95' },
  { name: 'Rose', bg: '#ffe4e6', text: '#881337' },
  { name: 'Amber', bg: '#fef3c7', text: '#78350f' },
  { name: 'Emerald', bg: '#d1fae5', text: '#064e3b' },
]
export const DEFAULT_COLORS: Record<ColorPart, ColorPair> = {
  title: { bg: '#fafafa', text: '#18181b' },
  group: { bg: '#c9141b', text: '#ffffff' },
  table: { bg: '#f4f4f5', text: '#52525b' },
  row: { bg: '#ffffff', text: '#18181b' },
  rowAlt: { bg: '#fafafa', text: '#18181b' },
  total: { bg: '#c9141b', text: '#ffffff' },
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** WCAG contrast between two `#rrggbb` colours. */
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
export const readable = ({ bg, text }: ColorPair) => contrast(bg, text) >= 4.5

export const DEFAULT_TERMS = `1. The rooms and spaces stay open for sale until we receive the signed quotation and the deposit.
2. The deposit is 50% of the grand total. The rest is due 14 days before arrival.
3. Send the rooming list and the menu choice at least 14 days before arrival.
4. The final number of guests is due 7 days before the event. We charge for that number or the actual one, whichever is higher.
5. Check-in starts at 14:00 and check-out is until 12:00. Earlier or later hours depend on availability.
6. A cancellation 30 days or more before arrival costs the deposit. After that we charge the full amount.
7. The client pays for damage to rooms, function spaces and equipment caused by their guests or suppliers.
8. Outside caterers, decorators and sound suppliers need our written approval. Music outdoors ends at 22:00.`

export const newTemplate = (villaId: string, companyName = ''): QuoteTemplateInput => ({
  villaId, name: '', isDefault: false, companyName, npwp: '', address: '', email: '', logo: null, logoSide: 'left', companySide: 'right',
  website: '', phone: '', officeAddress: '', showGroups: true, showSections: false, taxed: true, servicePct: 10, pb1Pct: 10,
  colors: structuredClone(DEFAULT_COLORS), terms: DEFAULT_TERMS, accounts: [],
})

export const lineAmount = (l: Pick<QuoteLine, 'qty' | 'days' | 'price'>) => roundHalfUp(l.qty * l.days * l.price)

/** Service goes on the price after discount, PB1 on the price plus service. */
export function quoteTotals(q: Pick<Quote, 'lines' | 'discountPct' | 'taxed'>, t: Pick<QuoteTemplateInput, 'servicePct' | 'pb1Pct'>) {
  const subtotal = q.lines.reduce((n, l) => n + lineAmount(l), 0)
  const discount = roundHalfUp((subtotal * q.discountPct) / 100)
  const net = subtotal - discount
  const service = q.taxed ? roundHalfUp((net * t.servicePct) / 100) : 0
  const pb1 = q.taxed ? roundHalfUp(((net + service) * t.pb1Pct) / 100) : 0
  return { subtotal, discount, net, service, pb1, total: net + service + pb1 }
}

/** A corporate or travel agent rate quotes prices a night. Its worth over the year is a figure the seller enters. */
export const quotesRates = (type: DealType) => type === 'corporate_rate' || type === 'ta_rate'

/** Lines under their group headings, in the order of LINE_GROUP; one block without heading when the template hides groups. */
export function quoteBlocks(lines: readonly QuoteLine[], showGroups: boolean) {
  const sorted = LINE_GROUP.keys.map((g) => ({ title: LINE_GROUP.map[g], lines: lines.filter((l) => l.group === g) })).filter((b) => b.lines.length > 0)
  return showGroups ? sorted : [{ title: '', lines: sorted.flatMap((b) => b.lines) }]
}

/** A property's template for a quotation: the default first, or the first one with the tax setting asked for. */
export function pickTemplate(templates: readonly QuoteTemplate[], villaId: string, taxed?: boolean) {
  const own = templates.filter((t) => t.villaId === villaId).sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
  return taxed === undefined ? own[0] : own.find((t) => t.taxed === taxed)
}

export function templateErrors(t: QuoteTemplateInput): Errors {
  const dim = COLOR_PART.keys.find((p) => !readable(t.colors[p]))
  const pct = (n: number) => !(n >= 0 && n <= 30) && '0 to 30 percent.'
  return {
    villaId: !t.villaId && 'Pick the property.',
    name: short(t.name) && 'Name the template.',
    companyName: short(t.companyName) && 'Enter the name that heads the document.',
    email: t.email.trim() !== '' && badEmail(t.email) && 'Enter a valid email address.',
    logo: t.logo !== null && !t.logo.type.startsWith('image/') && 'The logo has to be a picture.',
    servicePct: pct(t.servicePct),
    pb1Pct: pct(t.pb1Pct),
    colors: dim && `${COLOR_PART.map[dim]}: the text is hard to read on that background.`,
    accounts: t.accounts.some((a) => short(a.bank, 2) || short(a.number, 5) || short(a.holder)) ? 'Fill in the bank, the number and the holder of every account.' : new Set(t.accounts.map((a) => a.number.trim())).size < t.accounts.length && 'Two accounts have the same number.',
  }
}

export function quoteErrors(q: Quote): Errors {
  return {
    lines: q.lines.length === 0 ? 'Add at least one line.' : q.lines.some((l) => short(l.item, 2) || whole(l.qty, 1) || whole(l.days, 1) || whole(l.price)) && 'Every line needs an item, a quantity, nights or days, and a price.',
    discountPct: !(q.discountPct >= 0 && q.discountPct <= 100) && '0 to 100 percent.',
  }
}

/** Why the discount cannot go out yet, or null. The deal's own discount carries the approval. */
export function discountIssue(o: Pick<Opportunity, 'discount'>, pct: number, limitPct: number) {
  if (pct <= limitPct || (o.discount?.status === 'approved' && o.discount.pct >= pct)) return null
  return `A discount above ${limitPct}% needs the DOSM. Record it under Negotiation, then send this quotation.`
}

/** The option date once rooms are held, two weeks from now before that. */
export const quoteUntil = (o: Pick<Opportunity, 'optionDate'>, today: IsoDate) => o.optionDate ?? addDays(today, 14)

interface DocumentSource {
  deal: Opportunity
  account: SalesAccount | undefined
  template: QuoteTemplateInput
  quote: Quote
  version: number
  issued: IsoDate
  until: IsoDate
  preparedBy: string
  depositPct: number
}
export function quoteDocument({ deal: o, account, template, quote, version, issued, until, preparedBy, depositPct }: DocumentSource): QuoteDocument {
  const c = account?.contacts[0]
  return structuredClone({
    number: `${o.code}/V${version}`, issued, until, event: o.name, type: o.type, from: o.from, to: o.to, rooms: o.rooms, pax: o.pax,
    client: account?.name ?? '', contact: { name: c?.name ?? '', phone: c?.phone ?? '', email: c?.email ?? '' },
    payment: o.terms?.payment || `${depositPct}% deposit, the rest before arrival`, preparedBy, template, quote,
  })
}
