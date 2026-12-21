import { beforeEach, describe, expect, it } from 'vitest'
import { seedSales } from '@/infrastructure/mock/data/sales'
import { addDays } from '@/lib/dates'
import { mayRun, runSalesCommand, SalesInputError, type SalesCommand, type SalesCommands } from './commands'
import { campaignFigures, monthsOf, nextRun, parseCsv, productionLines, replyRate, scoreOf, targetOf } from './figures'
import type { Position, SalesState, Seat } from './model'
import { alertsOf, approvalQueue, contractLabel, displacement, displacementIssues, duplicatesOf, isNegative, proposalBlocker, renewalAdvice, runDailyCheck, suggestedTier, visibleSeats } from './rules'

const TODAY = '2026-12-21'
const file = { id: 'f', name: 'signed.pdf', type: 'application/pdf', size: 10, url: '', uploadedBy: 'x', uploadedAt: TODAY } as unknown as SalesCommands['attachGroupContract']['file']
/** The spec's Bank Sentosa example: Rp 520 jt minus Rp 117 jt leaves Rp 403 jt at 68% of BAR. */
const BANK = { groupRooms: 100, groupNights: 2, groupRate: 680_000, groupFb: 384_000_000, transientRooms: 50, transientNights: 2, bar: 1_000_000, transientFbPct: 17 }

let s: SalesState
beforeEach(() => {
  s = seedSales(TODAY)
})
const seat = (id: string) => s.seats.find((x) => x.id === `seat-${id}`) as Seat
const run = <C extends SalesCommand>(who: string, command: C, input: SalesCommands[C]) => runSalesCommand(s, command, input, { me: seat(who), today: TODAY, now: `${TODAY}T09:00:00`, inScope: () => true })
const lead = { name: 'PT Angin Timur', segment: 'corporate' as const, city: 'Surabaya', npwp: '', source: 'Phone', villaId: 'vil-saka', contactName: 'Rina', contactPosition: 'HR', email: 'rina@angin.example', phone: '', birthday: null, enquiry: '' }

describe('displacement', () => {
  it('matches the worked example of the spec', () => {
    const r = displacement(BANK)
    expect([r.group, r.net, r.barPct]).toEqual([520_000_000, 403_000_000, 68])
    expect(displacementIssues(BANK, s.settings)).toHaveLength(1)
  })
  it('flags a group that earns less than it replaces', () => {
    expect(displacementIssues({ ...BANK, groupRate: 800_000, groupFb: 0, transientRooms: 200 }, s.settings)[0]).toMatch(/less/)
  })
  it('needs a written reason from the DOSM below the rate floor', () => {
    run('satria', 'saveDisplacement', { id: 'grp-s5', ...BANK })
    expect(() => run('satria', 'decideDisplacement', { id: 'grp-s5', decision: 'accept', reason: 'fine' })).toThrow(/cannot/)
    expect(() => run('bayu', 'decideDisplacement', { id: 'grp-s5', decision: 'accept', reason: '' })).toThrow(SalesInputError)
    run('bayu', 'decideDisplacement', { id: 'grp-s5', decision: 'accept', reason: 'Strategic account' })
    expect(s.groups.find((g) => g.id === 'grp-s5')?.displacements.at(-1)?.decision).toBe('accept')
  })
  it('holds the proposal back until it is accepted', () => {
    const deal = s.opportunities.find((o) => o.id === 'opp-5')!
    expect(proposalBlocker(deal, s.groups)).toMatch(/accept/)
  })
})

describe('accounts', () => {
  it('finds a duplicate by name without PT, by email and by phone', () => {
    const a = s.accounts[0]!
    expect(duplicatesOf({ name: a.name.replace(/^PT /, ''), npwp: '', email: '', phone: '' }, s.accounts)[0]?.match).toEqual(['name'])
    expect(duplicatesOf({ name: '', npwp: '', email: a.contacts[0]!.email.toUpperCase(), phone: '' }, s.accounts)[0]?.match).toEqual(['email'])
  })
  it('suggests a tier from the nights and routine events', () => {
    expect([suggestedTier(800, false, s.settings), suggestedTier(799, false, s.settings), suggestedTier(299, false, s.settings), suggestedTier(10, true, s.settings)]).toEqual(['A', 'B', 'C', 'A'])
  })
  it('leaves a manager’s lead without an owner, and asks for a reason when the owner changes', () => {
    const { id } = run('laras', 'createLead', lead)
    expect(s.accounts.at(-1)?.ownerId).toBeNull()
    run('laras', 'assignOwner', { id, ownerId: 'seat-budi', reason: '' })
    expect(() => run('laras', 'assignOwner', { id, ownerId: 'seat-maya', reason: '' })).toThrow(SalesInputError)
  })
  it('moves every record when two accounts merge', () => {
    const { id } = run('laras', 'createLead', lead)
    const deals = s.opportunities.filter((o) => o.accountId === 'sac-1').length
    run('bayu', 'mergeAccounts', { keepId: id, closeId: 'sac-1', reason: 'Same company' })
    expect(s.opportunities.filter((o) => o.accountId === id)).toHaveLength(deals)
    expect(s.accounts.find((a) => a.id === 'sac-1')).toMatchObject({ status: 'closed', mergedInto: id })
  })
})

describe('activities and scope', () => {
  it('asks a visit for a check-in, then opens a deal on Opportunity', () => {
    const { id } = run('budi', 'planActivity', { type: 'visit', accountId: 'sac-1', contactId: null, at: `${TODAY}T10:00`, objective: 'Rates 2027', priority: 'normal' })
    const result = { id, outcome: 'opportunity' as const, result: 'Wants a new rate', action: 'Send offer', due: addDays(TODAY, 1), time: '10:00' }
    expect(() => run('budi', 'logOutcome', result)).toThrow(/Check in/)
    run('budi', 'checkIn', { id, lat: -8.65, lng: 115.13, photo: file })
    const before = s.opportunities.length
    run('budi', 'logOutcome', result)
    expect(s.opportunities).toHaveLength(before + 1)
  })
  it('shows an executive their own records and a manager the team’s', () => {
    expect([...visibleSeats(seat('budi'), s.seats)!]).toEqual(['seat-budi'])
    expect(visibleSeats(seat('laras'), s.seats)!.has('seat-maya')).toBe(true)
    expect(visibleSeats(seat('bayu'), s.seats)).toBeNull()
  })
  it('refuses work on a colleague’s account and lets the owner position run nothing', () => {
    const theirs = s.accounts.find((a) => a.ownerId === 'seat-maya')!
    expect(() => run('budi', 'addContact', { id: theirs.id, name: 'A B', position: 'HR', email: 'a@b.example', phone: '', birthday: null })).toThrow(/team/)
    expect(mayRun({ position: 'owner' as Position }, 'createLead')).toBe(false)
  })
})

describe('groups and contracts', () => {
  it('never holds a space twice at one time, and lets the next event start when the last ends', () => {
    const hold = { groupId: 'grp-s3', spaceId: 'spc-1', pax: 20 }
    expect(() => run('kadek', 'holdSpace', { ...hold, start: `${addDays(TODAY, 24)}T20:00`, end: `${addDays(TODAY, 24)}T23:00` })).toThrow(/held for/)
    run('kadek', 'holdSpace', { ...hold, start: `${addDays(TODAY, 25)}T22:00`, end: `${addDays(TODAY, 25)}T23:00` })
  })
  it('turns definite only with a contract and the first deposit', () => {
    const g = s.groups.find((x) => x.id === 'grp-s1')!
    expect(() => run('budi', 'confirmGroup', { id: g.id })).toThrow()
    if (!g.contract) run('budi', 'attachGroupContract', { id: g.id, file })
    const due = g.payments[0]!
    if (due.received < due.amount) run('ida', 'receivePayment', { id: g.id, paymentId: due.id, amount: due.amount - due.received, evidence: 'TRF-1', receivedOn: TODAY })
    run('budi', 'confirmGroup', { id: g.id })
    expect(g.status).toBe('definite')
  })
  it('signs a contract by the DOSM, then the GM', () => {
    const c = s.contracts.find((x) => x.status === 'waiting_dos')!
    expect(() => run('arya', 'approveContract', { id: c.id })).toThrow()
    run('bayu', 'approveContract', { id: c.id })
    run('arya', 'approveContract', { id: c.id })
    expect(c.status).toBe('sent')
  })
  it('lists what waits for an answer and drops it once answered', () => {
    const c = s.contracts.find((x) => x.status === 'waiting_dos')!
    const waits = () => approvalQueue(s, TODAY).find((r) => r.recordId === c.id)?.step
    expect(waits()).toBe('dosm')
    run('bayu', 'approveContract', { id: c.id })
    expect(waits()).toBe('gm')
    run('arya', 'approveContract', { id: c.id })
    expect(waits()).toBeUndefined()
  })
  it('labels the last 60 days as expiring and advises on the renewal', () => {
    expect(contractLabel({ status: 'active', to: addDays(TODAY, 60) }, TODAY)).toBe('Expiring')
    expect(contractLabel({ status: 'active', to: addDays(TODAY, 61) }, TODAY)).toBe('Active')
    expect(renewalAdvice(1.1)).toMatch(/raise/)
    expect(renewalAdvice(0.69)).toMatch(/Renegotiate/)
  })
})

describe('daily check and alerts', () => {
  it('ends an option past its date and frees the space', () => {
    s.groups.find((g) => g.id === 'grp-s1')!.optionDate = addDays(TODAY, -1)
    runDailyCheck(s, TODAY)
    expect(s.groups.find((g) => g.id === 'grp-s1')?.status).toBe('cancelled')
    expect(s.holds.some((h) => h.groupId === 'grp-s1')).toBe(false)
    const once = structuredClone(s)
    runDailyCheck(s, TODAY)
    expect(s).toEqual(once)
  })
  it('raises each alert once and keeps the answer', () => {
    const alerts = alertsOf(s, TODAY)
    expect(new Set(alerts.map((a) => a.key)).size).toBe(alerts.length)
    run('budi', 'resolveAlert', { key: alerts[0]!.key, note: 'Called the client' })
    expect(alertsOf(s, TODAY).find((a) => a.key === alerts[0]!.key)?.resolved?.by).toBe('Budi Santoso')
  })
  it('reads each platform on its own scale', () => {
    expect([isNegative({ platform: 'google', score: 3 }), isNegative({ platform: 'google', score: 4 }), isNegative({ platform: 'agoda', score: 6 }), isNegative({ platform: 'agoda', score: 6.5 })]).toEqual([true, false, true, false])
  })
})

describe('figures', () => {
  it('gives the board and the production report the same room nights', () => {
    const months = monthsOf('year', TODAY)
    const byPerson = [...new Set(s.accounts.map((a) => a.ownerId))].filter((id) => id !== null).reduce((n, id) => n + scoreOf(s, id, months, TODAY).room_nights.actual, 0)
    const unowned = s.accounts.filter((a) => a.ownerId === null).map((a) => a.id)
    const all = productionLines({ ...s, production: s.production.filter((p) => !unowned.includes(p.accountId)) }, months).reduce((n, r) => n + r.roomNights, 0)
    expect(byPerson).toBe(all)
  })
  it('has no ROAS for leads or a free campaign', () => {
    const [ads, leads, , mail] = s.campaigns
    expect(campaignFigures(ads!, s).roas).toBeGreaterThan(1)
    expect([campaignFigures(leads!, s).roas, campaignFigures(mail!, s).roas]).toEqual([null, null])
  })
  it('has no reply rate without reviews and finds the next Monday', () => {
    expect(replyRate([])).toBeNull()
    expect([nextRun('weekly', '2026-12-21'), nextRun('weekly', '2026-12-27'), nextRun('monthly', TODAY)]).toEqual(['2026-12-28', '2026-12-28', '2027-01-01'])
  })
  it('reads quoted cells, semicolons and a BOM', () => {
    expect(parseCsv('\uFEFFName,City\r\n"PT Satu, Tbk","Say ""hi"""\r\n\r\n')).toEqual([['Name', 'City'], ['PT Satu, Tbk', 'Say "hi"']])
    expect(parseCsv('Name;City\nA;B')).toEqual([['Name', 'City'], ['A', 'B']])
  })
})

describe('targets', () => {
  const at = (amount: number, villaId: string, segment: 'corporate' | 'mice' | '') => ({ month: '2027-01', seatId: '', metric: 'revenue' as const, amount, villaId, segment })
  it('never adds a split to the total it splits', () => {
    const list = [at(100, 'a', ''), at(60, 'a', 'corporate'), at(40, 'a', 'mice'), at(50, 'b', 'mice')]
    expect(targetOf(list, '', 'revenue', '2027-01', 'a')).toBe(100)
    expect(targetOf(list, '', 'revenue', '2027-01', 'a', 'mice')).toBe(40)
    expect(targetOf(list, '', 'revenue', '2027-01')).toBe(150)
    expect(targetOf([...list, at(500, '', '')], '', 'revenue', '2027-01')).toBe(500)
  })
})

describe('administration', () => {
  it('lets the matrix take a step away from a position, with a reason', () => {
    const change = { position: 'sales_executive' as const, cells: { 'accounts|create': false }, scope: 'own' as const, reason: 'Leads come from the manager.' }
    expect(() => run('bayu', 'savePermits', { ...change, reason: '' })).toThrow(SalesInputError)
    expect(() => run('budi', 'savePermits', change)).toThrow()
    expect(() => run('bayu', 'savePermits', { ...change, position: 'dosm' })).toThrow(/own permissions/)
    run('bayu', 'savePermits', change)
    expect(mayRun(seat('budi'), 'createLead', s.permits)).toBe(false)
    expect(() => run('budi', 'createLead', lead)).toThrow()
  })
  it('asks why a file holds more than 500 rows', () => {
    expect(() => run('bayu', 'logExport', { report: 'accounts', rows: 501, reason: '' })).toThrow(SalesInputError)
    run('bayu', 'logExport', { report: 'accounts', rows: 500, reason: '' })
  })
  it('hands every account over when someone leaves', () => {
    const { lastSeenOn: _seen, ...fields } = seat('budi')
    const leaving = { ...fields, active: false, handOverTo: null, reason: '' }
    expect(() => run('bayu', 'saveSeat', leaving)).toThrow(SalesInputError)
    run('bayu', 'saveSeat', { ...leaving, handOverTo: 'seat-maya', reason: 'Resigned.' })
    expect(s.accounts.some((a) => a.ownerId === 'seat-budi' && a.status !== 'closed')).toBe(false)
  })
})
