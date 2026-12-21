import { beforeEach, describe, expect, it } from 'vitest'
import { seedSales } from '@/infrastructure/mock/data/sales'
import { runSalesCommand, type SalesCommand, type SalesCommands } from './commands'
import type { SalesState, Seat } from './model'
import { COLOR_PRESETS, DEFAULT_COLORS, newTemplate, pickTemplate, quoteBlocks, quoteTotals, readable, type Quote, type QuoteLine } from './quotation'

const TODAY = '2026-12-21'
let s: SalesState
beforeEach(() => {
  s = seedSales(TODAY)
})
const run = <C extends SalesCommand>(who: string, command: C, input: SalesCommands[C]) =>
  runSalesCommand(s, command, input, { me: s.seats.find((x) => x.id === `seat-${who}`) as Seat, today: TODAY, now: `${TODAY}T09:00:00`, inScope: () => true })
const deal = (id: string) => s.opportunities.find((o) => o.id === id)!
const template = (id: string) => s.templates.find((t) => t.id === id)!
const line = (over: Partial<QuoteLine> = {}): QuoteLine => ({ group: 'rooms', section: '', item: 'Loft', detail: '', qty: 2, unit: 'room', days: 3, price: 1_000_000, ...over })
const input = (over = {}) => ({ ...newTemplate('vil-saka', 'Villa Saka'), name: 'Weddings', ...over })
/** East Java working visit: a prospect at Villa Lumbung with a draft of Rp 19.2 jt. */
const GOV = 'opp-6'
const quote = (over: Partial<Quote> = {}): Quote => ({ ...deal(GOV).quote!, ...over })
const available = () => run('maya', 'recordAvailability', { id: GOV, status: 'available', free: 4, alternatives: '', note: '' })

describe('totals', () => {
  it('puts service on the price after discount and PB1 on both', () => {
    expect(quoteTotals({ lines: [line(), line({ price: 4_000_000, qty: 1, days: 1 })], discountPct: 10, taxed: true }, { servicePct: 10, pb1Pct: 10 })).toEqual({ subtotal: 10_000_000, discount: 1_000_000, net: 9_000_000, service: 900_000, pb1: 990_000, total: 10_890_000 })
  })
  it('adds nothing when the prices include tax', () => {
    expect(quoteTotals({ lines: [line()], discountPct: 0, taxed: false }, { servicePct: 10, pb1Pct: 10 }).total).toBe(6_000_000)
  })
  it('groups lines in the printed order, or not at all', () => {
    const lines = [line({ group: 'food' }), line({ group: 'rooms' }), line({ group: 'food', item: 'Dinner' })]
    expect(quoteBlocks(lines, true).map((b) => [b.title, b.lines.length])).toEqual([['Rooms', 1], ['Food and beverage', 2]])
    expect(quoteBlocks(lines, false)).toHaveLength(1)
  })
  it('ships colours people can read', () => {
    expect([...COLOR_PRESETS, ...Object.values(DEFAULT_COLORS)].filter((p) => !readable(p))).toEqual([])
  })
})

describe('templates', () => {
  it('keeps one default per property', () => {
    const { id } = run('bayu', 'saveTemplate', { id: null, template: input({ isDefault: true }) })
    expect(s.templates.filter((t) => t.villaId === 'vil-saka' && t.isDefault).map((t) => t.id)).toEqual([id])
    expect(template('qtp-tirta-plus').isDefault).toBe(true)
    run('bayu', 'setDefaultTemplate', { id: 'qtp-saka-plus' })
    expect(template(id).isDefault).toBe(false)
  })
  it('makes the first template of a property its default', () => {
    const { id } = run('bayu', 'saveTemplate', { id: null, template: input({ villaId: 'vil-pandawa' }) })
    expect(template(id).isDefault).toBe(true)
  })
  it('refuses a second name, an unreadable colour, a half-filled account and a move', () => {
    const save = (over: object, id: string | null = null) => () => run('bayu', 'saveTemplate', { id, template: input(over) })
    expect(save({ name: 'villa saka, plus tax' })).toThrow(/with that name/)
    expect(save({ colors: { ...DEFAULT_COLORS, total: { bg: '#ffffff', text: '#eeeeee' } } })).toThrow(/Grand total/)
    expect(save({ accounts: [{ bank: 'BCA', number: '', holder: '' }] })).toThrow(/holder/)
    expect(save({ villaId: 'vil-tirta' }, 'qtp-saka-incl')).toThrow(/stays with its property/)
  })
  it('keeps a default with siblings and one an open deal uses', () => {
    expect(() => run('bayu', 'deleteTemplate', { id: 'qtp-tirta-plus' })).toThrow(/default first/)
    expect(() => run('bayu', 'deleteTemplate', { id: 'qtp-lumbung-plus' })).toThrow(/1 open deal uses/)
    run('bayu', 'deleteTemplate', { id: 'qtp-saka-incl' })
    expect(s.templates.some((t) => t.id === 'qtp-saka-incl')).toBe(false)
  })
  it('is the Director’s work', () => {
    expect(() => run('budi', 'saveTemplate', { id: null, template: input() })).toThrow(/cannot/)
  })
  it('finds the template with the tax setting asked for', () => {
    expect([pickTemplate(s.templates, 'vil-saka')?.id, pickTemplate(s.templates, 'vil-saka', false)?.id, pickTemplate(s.templates, 'vil-none')]).toEqual(['qtp-saka-plus', 'qtp-saka-incl', undefined])
  })
})

describe('a quotation on a deal', () => {
  it('needs full lines and a template of the same property', () => {
    expect(() => run('maya', 'saveQuote', { id: GOV, quote: quote({ lines: [line({ item: '' })] }) })).toThrow(/Every line/)
    expect(() => run('maya', 'saveQuote', { id: GOV, quote: quote({ templateId: 'qtp-saka-plus' }) })).toThrow(/of this property/)
  })
  it('sends the lines as the deal value and freezes the document', () => {
    available()
    run('maya', 'saveQuote', { id: GOV, quote: quote({ lines: [line()], discountPct: 5 }) })
    run('maya', 'sendProposal', { id: GOV, value: 1, file: null })
    const sent = deal(GOV).proposals.at(-1)!
    expect([deal(GOV).value, sent.value, sent.document?.number]).toEqual([5_700_000, 5_700_000, 'OPP-006/V1'])
    const t = template('qtp-lumbung-plus')
    run('bayu', 'saveTemplate', { id: t.id, template: { ...t, companyName: 'New name' } })
    expect(deal(GOV).proposals.at(-1)!.document?.template.companyName).toBe('Villa Lumbung')
  })
  it('waits for the DOSM above the limit', () => {
    available()
    run('maya', 'saveQuote', { id: GOV, quote: quote({ discountPct: 5 }) })
    run('maya', 'sendProposal', { id: GOV, value: 0, file: null })
    run('maya', 'saveQuote', { id: GOV, quote: quote({ discountPct: 15 }) })
    expect(() => run('maya', 'sendProposal', { id: GOV, value: 0, file: null })).toThrow(/DOSM/)
    run('maya', 'negotiate', { id: GOV, rate: 1_600_000, inclusions: '', payment: '14 days', discountPct: 15, discountReason: 'Yearly visits' })
    run('bayu', 'decideDiscount', { id: GOV, approve: true, reason: '' })
    run('maya', 'sendProposal', { id: GOV, value: 0, file: null })
    expect(deal(GOV).proposals).toHaveLength(2)
  })
  it('starts the demo with lines that match the deal value', () => {
    for (const id of ['opp-1', GOV]) expect(quoteTotals(deal(id).quote!, template(deal(id).quote!.templateId)).net).toBe(deal(id).value)
  })
})
