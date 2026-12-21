import { addDays, daysBetween, type IsoDate } from '@/lib/dates'
import { findById, RuleError } from '../errors'
import { badEmail, refuse, short, state, whole, type Errors } from './checks'
import type { ActivityInput, CampaignInput, CommandContext, CommandResult, GroupInput, OpportunityInput, ReviewInput, ScheduleInput } from './commands'
import {
  ACCOUNT_STATUS,
  CAMPAIGN_STATUS,
  CONNECTOR,
  CONNECTOR_INFO,
  contractStatusText,
  FIXED_MASTER,
  GROUP_STATUS,
  MASTER,
  STAGE,
  type ActionPlan,
  type Activity,
  type AlertAction,
  type CampaignChannel,
  type Campaign,
  type Connector,
  type Contact,
  type Entry,
  type IntegrationMapping,
  type IntegrationRun,
  type MasterItem,
  type Opportunity,
  type Position,
  type Review,
  type RoomingInput,
  type SalesAccount,
  type SalesContract,
  type SalesGroup,
  type SalesState,
  type Sentiment,
} from './model'
import { templateErrors, type QuoteTemplateInput } from './quotation'
import { holdClash, isOpen, latestDisplacement, masterUsage, pickedUp, reviewStatus, roomsHeld } from './rules'

type Id = { id: string }

/** Corrections and removals: every record can be changed or taken away while nothing hangs on it yet. */
export interface EditCommands {
  editContact: Id & { contact: Contact }
  removeContact: Id & { contactId: string }
  closeAccount: Id & { reason: string }
  reopenAccount: Id & { reason: string }
  deleteAccount: Id
  requestMerge: { accountId: string; otherId: string; reason: string }
  dismissMerge: Id

  editActivity: Id & ActivityInput
  saveActivityDraft: Id & { result: string }
  deleteActivity: Id

  editOpportunity: Id & Omit<OpportunityInput, 'accountId'>
  deleteOpportunity: Id

  editGroup: Id & Omit<GroupInput, 'accountId' | 'opportunityId'>
  linkGroup: Id & { opportunityId: string }
  deleteGroup: Id
  editHold: Id & { spaceId: string; start: string; end: string; pax: number }
  editPayment: Id & { paymentId: string; due: IsoDate; amount: number }
  removePayment: Id & { paymentId: string }
  editRooming: Id & RoomingInput & { rowId: string }
  importRooming: Id & { rows: RoomingInput[] }
  syncRooming: Id

  deleteContract: Id
  syncContract: Id

  editCampaign: Id & CampaignInput
  deleteCampaign: Id
  deleteResult: Id & { week: IsoDate; channel: CampaignChannel }

  editReview: Id & ReviewInput
  tagReview: Id & { sentiment: Sentiment; topics: string[] }
  deleteReview: Id

  editActionPlan: Id & Omit<ActionPlan, 'id' | 'done'>
  deleteActionPlan: Id
  editSchedule: Id & ScheduleInput
  deleteSchedule: Id
  runSchedule: Id & { rows: number }

  acknowledgeAlert: { key: string; note: string }
  reassignAlert: { key: string; toSeatId: string; note: string }
  escalateAlert: { key: string; note: string }

  saveMaster: Omit<MasterItem, 'id' | 'updatedBy' | 'updatedAt'> & { id: string | null }
  deleteMaster: Id
  deleteSpace: Id
  deleteSeat: Id

  /** `at` is the clock of the simulation; empty means now. */
  syncConnector: { connector: Connector; villaId: string; from: IsoDate; to: IsoDate; at: string }
  retryRun: Id
  saveMapping: Omit<IntegrationMapping, 'id'> & { id: string | null }
  deleteMapping: Id

  saveTemplate: { id: string | null; template: QuoteTemplateInput }
  setDefaultTemplate: Id
  deleteTemplate: Id
}

const SELL: readonly Position[] = ['sales_executive', 'sales_manager', 'dosm']
const LEAD: readonly Position[] = ['sales_manager', 'dosm']
const MARKET: readonly Position[] = ['marketing', 'dosm']
const ROOMS: readonly Position[] = ['reservation', ...SELL]
const EVERYBODY: readonly Position[] = [...SELL, 'gm', 'revenue', 'reservation', 'banquet', 'marketing', 'finance']

export const EDIT_POSITIONS: Record<keyof EditCommands, readonly Position[]> = {
  editContact: SELL,
  removeContact: SELL,
  closeAccount: LEAD,
  reopenAccount: LEAD,
  deleteAccount: SELL,
  requestMerge: SELL,
  dismissMerge: LEAD,
  editActivity: SELL,
  saveActivityDraft: SELL,
  deleteActivity: SELL,
  editOpportunity: SELL,
  deleteOpportunity: SELL,
  editGroup: [...SELL, 'banquet'],
  linkGroup: SELL,
  deleteGroup: SELL,
  editHold: [...SELL, 'banquet', 'reservation', 'revenue'],
  editPayment: ['finance', ...SELL],
  removePayment: ['finance', ...SELL],
  editRooming: ROOMS,
  importRooming: ROOMS,
  syncRooming: ['reservation', 'revenue'],
  deleteContract: SELL,
  syncContract: ['revenue', 'reservation'],
  editCampaign: MARKET,
  deleteCampaign: MARKET,
  deleteResult: MARKET,
  editReview: MARKET,
  tagReview: MARKET,
  deleteReview: MARKET,
  editActionPlan: [...LEAD, 'revenue', 'gm'],
  deleteActionPlan: [...LEAD, 'revenue', 'gm'],
  editSchedule: ['dosm', 'gm'],
  deleteSchedule: ['dosm', 'gm'],
  runSchedule: ['dosm', 'gm'],
  acknowledgeAlert: EVERYBODY,
  reassignAlert: [...LEAD, 'gm'],
  escalateAlert: EVERYBODY,
  saveMaster: ['dosm', 'revenue'],
  deleteMaster: ['dosm', 'revenue'],
  deleteSpace: ['dosm', 'banquet'],
  deleteSeat: ['dosm'],
  syncConnector: ['dosm', 'revenue', 'finance'],
  retryRun: ['dosm', 'revenue', 'finance'],
  saveMapping: ['dosm', 'revenue'],
  deleteMapping: ['dosm', 'revenue'],
  saveTemplate: ['dosm'],
  setDefaultTemplate: ['dosm'],
  deleteTemplate: ['dosm'],
}

/** What `runSalesCommand` hands over: the state, the person, and the lookups that check scope and owner. */
export interface EditTools {
  s: SalesState
  ctx: CommandContext
  seq: (key: string) => number
  note: (record: { history: Entry[] }, label: string, text?: string) => void
  done: (entity: string, record: { id: string; code: string }, summary: string) => CommandResult
  villa: (villaId: string) => void
  accountOf: (id: string) => SalesAccount
  activityOf: (id: string) => Activity
  dealOf: (id: string) => Opportunity
  groupOf: (id: string) => SalesGroup
  contractOf: (id: string) => SalesContract
  campaignOf: (id: string) => Campaign
  reviewOf: (id: string) => Review
  errors: {
    deal: (i: Omit<OpportunityInput, 'accountId'>) => Errors
    group: (i: Omit<GroupInput, 'accountId' | 'opportunityId'>) => Errors
    campaign: (i: CampaignInput) => Errors
    review: (i: ReviewInput) => Errors
    plan: (i: Omit<ActionPlan, 'id' | 'done'>) => Errors
    schedule: (i: ScheduleInput) => Errors
    activity: (i: ActivityInput) => Errors
    rooming: (g: SalesGroup, i: RoomingInput, free: number) => Errors
  }
}

export function editCommands({ s, ctx, seq, note, done, villa, accountOf, activityOf, dealOf, groupOf, contractOf, campaignOf, reviewOf, errors }: EditTools): { [C in keyof EditCommands]: (i: EditCommands[C]) => CommandResult } {
  const { me, today, now } = ctx
  const plain = (id: string) => ({ id, code: id })
  const accountHas = (id: string) => [s.activities, s.opportunities, s.groups, s.contracts, s.production].some((list: readonly { accountId: string }[]) => list.some((r) => r.accountId === id)) || s.campaigns.some((c) => c.leadIds.includes(id))
  const freeRooms = (g: SalesGroup) => roomsHeld(g) - pickedUp(g)
  const planOf = (id: string) => {
    const p = findById(s.actionPlans, id, 'action')
    state(!p.done, 'It is done already, and the record stays.')
    return p
  }
  const templateOf = (id: string) => {
    const t = findById(s.templates, id, 'template')
    villa(t.villaId)
    return t
  }
  const makeDefault = (id: string) => {
    const { villaId } = findById(s.templates, id, 'template')
    for (const t of s.templates) if (t.villaId === villaId) t.isDefault = t.id === id
  }
  const alert = (key: string, kind: AlertAction['kind'], text: string, toSeatId: string | null = null) => {
    state(!s.alertActions.some((a) => a.key === key && a.kind === 'resolved'), 'Someone answered this alert already.')
    s.alertActions.push({ key, kind, toSeatId, note: text.trim(), by: me.name, at: now })
    return done('sales-alert', plain(key), `Alert ${kind}${text.trim() && `: ${text.trim()}`}`)
  }

  /** One simulated exchange: it counts the records the console holds and flags what has no mapping. */
  function sync({ connector, villaId, from, to, at: clock }: EditCommands['syncConnector'], retryOf: string | null) {
    villa(villaId)
    const at = (r: { villaId: string }) => r.villaId === villaId
    const mapped = new Set(s.mappings.filter((m) => m.connector === connector && at(m)).map((m) => m.accountId))
    const active = s.contracts.filter((c) => at(c) && c.status === 'active')
    const blocks = s.groups.filter((g) => at(g) && g.status === 'definite')
    const spend = s.campaigns.filter((c) => c.villaIds.includes(villaId)).flatMap((c) => c.results)
    const counts: Record<Connector, [number, number]> = {
      pms_read: [s.production.filter(at).length, 0],
      pms_write: [0, active.length + blocks.length],
      banquet: [s.spaces.filter(at).length, blocks.filter((g) => g.beo?.signed).length],
      booking_engine: [spend.length, 0],
      ads: [spend.length, 0],
      str: [s.market.filter(at).length, 0],
      reviews: [s.reviews.filter(at).length, 0],
      finance: [s.groups.filter(at).flatMap((g) => g.payments).length, s.accounts.filter((a) => at(a) && a.credit?.status === 'approved').length],
    }
    const unmapped = connector === 'pms_read' ? s.accounts.filter((a) => a.status === 'active' && s.production.some((p) => p.accountId === a.id && at(p)) && !mapped.has(a.id)) : []
    const [read, written] = counts[connector]
    const run: IntegrationRun = {
      id: `run-${seq('run')}`, connector, villaId, from, to, startedAt: clock || now, endedAt: clock || now, read, written, by: me.name, retryOf,
      status: unmapped.length === 0 ? 'success' : 'partial',
      errors: unmapped.map((a) => ({ record: a.code, message: `${a.name} has no profile number at this property. Add a mapping, then retry.` })),
    }
    if (connector === 'pms_write') {
      for (const c of active) c.pms = { status: 'synced', reference: c.rateCode, at: now }
      for (const g of blocks) g.pms = { status: 'synced', reference: `BLK-${g.code.slice(4)}`, at: now }
    }
    s.runs.unshift(run)
    return done('sales-sync', plain(run.id), `Simulated ${CONNECTOR.map[connector].toLowerCase()}: ${read} read, ${written} written, ${run.errors.length} errors`)
  }

  return {
    editContact(i) {
      const a = accountOf(i.id)
      const c = findById(a.contacts, i.contact.id, 'contact')
      const n = i.contact
      refuse({ name: short(n.name, 2) && 'Enter the contact’s name.', position: short(n.position, 2) && 'Enter their position.', email: n.email.trim() ? badEmail(n.email) && 'Enter a valid email address.' : !n.phone.trim() && 'Enter an email or a phone number.', birthday: n.birthday !== null && n.birthday > today && 'A birthday lies in the past.' })
      Object.assign(c, { name: n.name.trim(), position: n.position.trim(), email: n.email.trim(), phone: n.phone.trim(), birthday: n.birthday })
      note(a, 'Contact changed', c.name)
      return done('sales-account', a, `Edited ${c.name} at ${a.name}`)
    },
    removeContact(i) {
      const a = accountOf(i.id)
      const c = findById(a.contacts, i.contactId, 'contact')
      state(a.contacts.length > 1, 'An account keeps at least one contact. Edit this one instead.')
      a.contacts = a.contacts.filter((x) => x.id !== c.id)
      for (const x of s.activities) if (x.contactId === c.id) x.contactId = null
      note(a, 'Contact removed', c.name)
      return done('sales-account', a, `Removed ${c.name} from ${a.name}`)
    },
    closeAccount(i) {
      const a = accountOf(i.id)
      state(a.status !== 'closed', `${a.name} is closed already.`)
      state(!s.opportunities.some((o) => o.accountId === a.id && isOpen(o)), 'Win or lose its open deals first.')
      state(!s.contracts.some((c) => c.accountId === a.id && c.status === 'active'), 'An active contract still runs with this account.')
      refuse({ reason: short(i.reason) && 'Say why.' })
      a.status = 'closed'
      a.reactivation = null
      note(a, 'Closed', i.reason)
      return done('sales-account', a, `Closed ${a.name}: ${i.reason.trim()}`)
    },
    reopenAccount(i) {
      const a = accountOf(i.id)
      state(a.status === 'closed' && !a.mergedInto, a.mergedInto ? `${a.name} was merged into another account.` : `${a.name} is ${ACCOUNT_STATUS.map[a.status].toLowerCase()}.`)
      refuse({ reason: short(i.reason) && 'Say why.' })
      a.status = a.tier && a.ownerId ? 'active' : 'new'
      if (a.status === 'active') a.activatedOn = today
      note(a, 'Opened again', i.reason)
      return done('sales-account', a, `Opened ${a.name} again`)
    },
    deleteAccount(i) {
      const a = accountOf(i.id)
      state(a.status === 'new' && !accountHas(a.id), `${a.name} has records behind it. Close the account instead, so its history stays.`)
      s.accounts = s.accounts.filter((x) => x.id !== a.id)
      s.mergeRequests = s.mergeRequests.filter((m) => m.accountId !== a.id && m.otherId !== a.id)
      return done('sales-account', a, `Deleted lead ${a.name}`)
    },
    requestMerge(i) {
      const a = accountOf(i.accountId)
      const other = findById(s.accounts, i.otherId, 'account')
      refuse({ reason: short(i.reason) && 'Say why they are the same company.' })
      state(a.id !== other.id && !a.mergedInto && !other.mergedInto, 'Pick two open accounts.')
      state(!s.mergeRequests.some((m) => [m.accountId, m.otherId].includes(a.id) && [m.accountId, m.otherId].includes(other.id)), 'A manager has this request already.')
      s.mergeRequests.push({ id: `mrg-${seq('merge')}`, accountId: a.id, otherId: other.id, reason: i.reason.trim(), by: me.name, at: now })
      note(a, 'Merge requested', `With ${other.code} ${other.name}`)
      return done('sales-account', a, `Asked to merge ${a.code} and ${other.code}`)
    },
    dismissMerge(i) {
      const m = findById(s.mergeRequests, i.id, 'merge request')
      s.mergeRequests = s.mergeRequests.filter((x) => x.id !== m.id)
      const a = findById(s.accounts, m.accountId, 'account')
      note(a, 'Merge refused', 'The two stay separate')
      return done('sales-account', a, `Kept ${a.code} separate`)
    },

    editActivity(i) {
      const a = activityOf(i.id)
      state(!a.doneAt, 'The result is recorded, so the plan stays as it was.')
      state(!a.checkIn || (a.type === i.type && a.accountId === i.accountId), 'You checked in already: the account and type stay.')
      refuse(errors.activity(i))
      accountOf(i.accountId)
      const moved = a.at !== i.at
      Object.assign(a, { type: i.type, accountId: i.accountId, contactId: i.contactId, at: i.at, objective: i.objective.trim(), priority: i.priority })
      note(a, moved ? 'Moved' : 'Plan changed', moved ? i.at.replace('T', ' ') : '')
      return done('sales-activity', a, `Edited ${a.code}`)
    },
    saveActivityDraft(i) {
      const a = activityOf(i.id)
      state(!a.doneAt, 'The result is recorded already.')
      refuse({ result: short(i.result) && 'Write what came out of it.' })
      a.result = i.result.trim()
      note(a, 'Draft saved')
      return done('sales-activity', a, `Saved a draft result for ${a.code}`)
    },
    deleteActivity(i) {
      const a = activityOf(i.id)
      state(!a.doneAt && !a.checkIn, 'It has a check-in or a result, so the record stays.')
      state(new Date(now).getTime() - new Date(a.createdAt).getTime() < 24 * 3_600_000, 'An activity can be deleted within 24 hours. Move it to another day instead.')
      s.activities = s.activities.filter((x) => x.id !== a.id)
      return done('sales-activity', a, `Deleted ${a.code}`)
    },

    editOpportunity(i) {
      const o = dealOf(i.id)
      state(isOpen(o), `${o.code} is ${STAGE.map[o.stage].toLowerCase()}.`)
      refuse({ ...errors.deal(i), villaId: o.groupId !== null && i.villaId !== o.villaId && 'Its group is at the first property. Cancel the group first.' })
      villa(i.villaId)
      const { id: _id, ...rest } = i
      Object.assign(o, rest, { name: i.name.trim() })
      note(o, 'Deal changed')
      return done('sales-opportunity', o, `Edited ${o.code}`)
    },
    deleteOpportunity(i) {
      const o = dealOf(i.id)
      state(o.stage === 'prospect' && !o.groupId && !o.contractId && o.proposals.length === 0, 'Work has started on this deal. Mark it lost with a reason instead.')
      s.opportunities = s.opportunities.filter((x) => x.id !== o.id)
      for (const a of s.activities) if (a.opportunityId === o.id) a.opportunityId = null
      return done('sales-opportunity', o, `Deleted deal ${o.name}`)
    },

    editGroup(i) {
      const g = groupOf(i.id)
      const early = g.status === 'enquiry' || g.status === 'prospect'
      state(early || g.status === 'tentative' || g.status === 'definite', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      refuse(errors.group(i))
      villa(i.villaId)
      const basis = i.start !== g.start || i.end !== g.end || i.rooms !== g.rooms || i.villaId !== g.villaId
      state(!basis || early, 'The offer rests on these dates, rooms and property. Cancel the group and open a new one.')
      state(!basis || !s.holds.some((h) => h.groupId === g.id), 'Release its function spaces before you change the dates, rooms or property.')
      const { id: _id, ...rest } = i
      Object.assign(g, rest, { name: i.name.trim(), fbNeeds: i.fbNeeds.trim() })
      if (basis) {
        const from = i.start.slice(0, 10)
        g.nights = i.rooms > 0 ? Math.max(1, daysBetween(from, i.end.slice(0, 10))) : 0
        g.cutoff = addDays(from, -s.settings.cutoffDays)
        const d = latestDisplacement(g)
        if (d && d.decision !== 'decline') Object.assign(d, { decision: 'review', reason: 'The dates, rooms or property changed', decidedBy: me.name })
      }
      note(g, 'Enquiry changed', basis && g.displacements.length > 0 ? 'Revenue calculates displacement again' : '')
      return done('sales-group', g, `Edited ${g.code}`)
    },
    linkGroup(i) {
      const g = groupOf(i.id)
      state(!g.opportunityId, `${g.code} has a deal already.`)
      refuse({ opportunityId: !i.opportunityId && 'Pick the deal.' })
      const o = dealOf(i.opportunityId)
      state(o.accountId === g.accountId && o.villaId === g.villaId && !o.groupId, 'That deal belongs to another account or property, or has a group already.')
      g.opportunityId = o.id
      o.groupId = g.id
      note(g, 'Deal linked', o.code)
      note(o, 'Group linked', g.code)
      return done('sales-group', g, `Linked ${g.code} to ${o.code}`)
    },
    deleteGroup(i) {
      const g = groupOf(i.id)
      state(g.status === 'enquiry' && g.displacements.length === 0 && g.payments.length === 0, 'Work has started on this group. Cancel it with a reason instead.')
      s.groups = s.groups.filter((x) => x.id !== g.id)
      s.holds = s.holds.filter((h) => h.groupId !== g.id)
      for (const o of s.opportunities) if (o.groupId === g.id) o.groupId = null
      return done('sales-group', g, `Deleted enquiry ${g.name}`)
    },
    editHold(i) {
      const h = findById(s.holds, i.id, 'space hold')
      const g = groupOf(h.groupId)
      const space = s.spaces.find((x) => x.id === i.spaceId && x.active)
      refuse({ spaceId: (!space || space.villaId !== g.villaId) && 'Pick a space at the group’s property.', end: (!i.end || i.end <= i.start) && 'The end is after the start.', pax: (whole(i.pax, 1) && 'Enter the number of people.') || (space !== undefined && i.pax > space.capacity && `${space.name} seats ${space.capacity}.`) })
      const clash = holdClash(s.holds, i, h.id)
      if (clash) throw new RuleError('SPACE_TAKEN', `${space!.name} is held for ${s.groups.find((x) => x.id === clash.groupId)?.name ?? 'another group'} at that time.`)
      Object.assign(h, { spaceId: i.spaceId, start: i.start, end: i.end, pax: i.pax })
      note(g, 'Space hold changed', space!.name)
      return done('sales-group', g, `Changed a space hold of ${g.code}`)
    },
    editPayment(i) {
      const g = groupOf(i.id)
      state(g.status !== 'closed' && g.status !== 'cancelled', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      const p = findById(g.payments, i.paymentId, 'payment')
      refuse({ due: !i.due && 'Pick the due date.', amount: (whole(i.amount, 1) && 'Enter the amount.') || (i.amount < p.received && 'Finance received more than that already.') })
      Object.assign(p, { due: i.due, amount: i.amount })
      note(g, 'Payment changed', i.due)
      return done('sales-group', g, `Changed a payment of ${g.code}`)
    },
    removePayment(i) {
      const g = groupOf(i.id)
      const p = findById(g.payments, i.paymentId, 'payment')
      state(p.received === 0, 'Finance recorded money on it, so it stays.')
      g.payments = g.payments.filter((x) => x.id !== p.id)
      note(g, 'Payment removed', p.due)
      return done('sales-group', g, `Removed a planned payment of ${g.code}`)
    },
    editRooming(i) {
      const g = groupOf(i.id)
      state(g.status === 'definite', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      const r = findById(g.rooming, i.rowId, 'guest')
      refuse(errors.rooming(g, i, freeRooms(g) + r.rooms))
      Object.assign(r, { guest: i.guest.trim(), roomType: i.roomType, from: i.from, to: i.to, rooms: i.rooms })
      g.pms = null
      return done('sales-group', g, `Edited ${r.guest} on the rooming list of ${g.code}`)
    },
    importRooming(i) {
      const g = groupOf(i.id)
      state(g.status === 'definite', 'Names go in once the group is definite.')
      refuse({ rows: i.rows.length === 0 && 'No valid row to import.' })
      for (const r of i.rows) {
        refuse(errors.rooming(g, r, freeRooms(g)))
        g.rooming.push({ ...r, guest: r.guest.trim(), id: `rm-${seq('rooming')}`, addedOn: today })
      }
      g.pms = null
      note(g, 'Rooming list imported', `${i.rows.length} rows`)
      return done('sales-group', g, `Imported ${i.rows.length} guests into ${g.code}`)
    },
    syncRooming(i) {
      const g = groupOf(i.id)
      state(g.status === 'definite' && g.rooming.length > 0, 'Add names to a definite group first.')
      g.pms = { status: 'synced', reference: `BLK-${g.code.slice(4)}`, at: now }
      note(g, 'Rooming list sent, simulated', g.pms.reference)
      return done('sales-group', g, `Simulated the property system sync of ${g.code}`)
    },

    deleteContract(i) {
      const c = contractOf(i.id)
      state(c.status === 'draft' && c.approvals.length === 0, c.status === 'draft' ? 'An approver sent it back, so the record stays. Edit it instead.' : `${c.code} is ${contractStatusText(c.status)}, so it stays.`)
      s.contracts = s.contracts.filter((x) => x.id !== c.id)
      for (const o of s.opportunities) if (o.contractId === c.id) o.contractId = null
      return done('sales-contract', c, `Deleted draft ${c.code}, version ${c.version}`)
    },
    syncContract(i) {
      const c = contractOf(i.id)
      state(c.status === 'active', 'Only an active contract has a rate code to load.')
      c.pms = { status: 'synced', reference: c.rateCode, at: now }
      note(c, 'Rate code loaded, simulated', c.rateCode)
      return done('sales-contract', c, `Simulated the rate load of ${c.code}`)
    },

    editCampaign(i) {
      const c = campaignOf(i.id)
      state(c.status === 'planned', `${c.code} is ${CAMPAIGN_STATUS.map[c.status].toLowerCase()}, so the plan stays as approved.`)
      refuse(errors.campaign(i))
      i.villaIds.forEach(villa)
      const { id: _id, ...rest } = i
      const signed = c.budgetApprovedBy !== null || c.rateApprovedBy !== null
      Object.assign(c, structuredClone(rest), { name: i.name.trim(), villaId: i.villaIds[0], budgetApprovedBy: null, rateApprovedBy: null })
      note(c, 'Plan changed', signed ? 'Both approvals start again' : '')
      return done('sales-campaign', c, `Edited ${c.code}`)
    },
    deleteCampaign(i) {
      const c = campaignOf(i.id)
      state(c.status === 'planned', `${c.code} is ${CAMPAIGN_STATUS.map[c.status].toLowerCase()}, so the record stays.`)
      s.campaigns = s.campaigns.filter((x) => x.id !== c.id)
      return done('sales-campaign', c, `Deleted campaign ${c.name}`)
    },
    deleteResult(i) {
      const c = campaignOf(i.id)
      state(c.status !== 'evaluated', 'The campaign is evaluated, so its results stay.')
      c.results = c.results.filter((r) => r.week !== i.week || r.channel !== i.channel)
      note(c, 'Results removed', `Week of ${i.week}`)
      return done('sales-campaign', c, `Removed a week of results from ${c.code}`)
    },

    editReview(i) {
      const r = reviewOf(i.id)
      state(reviewStatus(r) === 'new', 'It has a reply or a repair, so the review stays as it was.')
      refuse(errors.review(i))
      villa(i.villaId)
      const { id: _id, ...rest } = i
      Object.assign(r, rest, { text: i.text.trim() })
      return done('sales-review', r, `Edited ${r.code}`)
    },
    tagReview(i) {
      const r = reviewOf(i.id)
      Object.assign(r, { sentiment: i.sentiment, topics: i.topics })
      return done('sales-review', r, `Tagged ${r.code} as ${i.sentiment}`)
    },
    deleteReview(i) {
      const r = reviewOf(i.id)
      state(reviewStatus(r) === 'new', 'It has a reply or a repair, so the record stays.')
      s.reviews = s.reviews.filter((x) => x.id !== r.id)
      return done('sales-review', r, `Deleted ${r.code}`)
    },

    editActionPlan(i) {
      const p = planOf(i.id)
      refuse(errors.plan(i))
      Object.assign(p, i)
      return done('sales-action', plain(p.id), `Edited action: ${p.action}`)
    },
    deleteActionPlan(i) {
      const p = planOf(i.id)
      s.actionPlans = s.actionPlans.filter((x) => x.id !== p.id)
      return done('sales-action', plain(p.id), `Deleted action: ${p.action}`)
    },
    editSchedule(i) {
      const x = findById(s.schedules, i.id, 'schedule')
      refuse(errors.schedule(i))
      Object.assign(x, i, { recipients: i.recipients.trim() })
      return done('sales-schedule', plain(x.id), `Edited the schedule of ${x.report}`)
    },
    deleteSchedule(i) {
      const x = findById(s.schedules, i.id, 'schedule')
      s.schedules = s.schedules.filter((y) => y.id !== x.id)
      return done('sales-schedule', plain(x.id), `Deleted the schedule of ${x.report}`)
    },
    runSchedule(i) {
      const x = findById(s.schedules, i.id, 'schedule')
      x.runs.unshift({ at: now, by: me.name, rows: i.rows, status: 'delivered', note: 'Test run, simulated' })
      return done('sales-schedule', plain(x.id), `Simulated a run of ${x.report}`)
    },

    acknowledgeAlert: (i) => alert(i.key, 'acknowledged', i.note),
    reassignAlert(i) {
      refuse({ toSeatId: !s.seats.some((x) => x.id === i.toSeatId && x.active) && 'Pick who takes it.', note: short(i.note) && 'Say why.' })
      return alert(i.key, 'reassigned', i.note, i.toSeatId)
    },
    escalateAlert(i) {
      refuse({ note: short(i.note) && 'Say what you need from your manager.' })
      return alert(i.key, 'escalated', i.note, me.managerId)
    },

    saveMaster(i) {
      const old = i.id ? findById(s.master, i.id, 'master record') : null
      const same = s.master.filter((m) => m.kind === i.kind && m.id !== i.id)
      const fixed = FIXED_MASTER.includes(i.kind)
      refuse({ code: (short(i.code, 1) && 'Enter a code.') || (same.some((m) => m.code.toLowerCase() === i.code.trim().toLowerCase()) && 'That code exists in this list.') || (fixed && !old && 'The sales flow fixes this list. Switch an item off instead.'), label: (short(i.label, 2) && 'Enter a label.') || (same.some((m) => m.label.toLowerCase() === i.label.trim().toLowerCase()) && 'That label exists in this list.') || (fixed && old !== null && old.label !== i.label.trim() && 'The sales flow fixes this name.'), effective: !i.effective && 'Pick a date.', active: !i.active && same.every((m) => !m.active) && 'Keep at least one item active.' })
      const fields = { kind: i.kind, code: i.code.trim(), label: i.label.trim(), value: i.value.trim(), effective: i.effective, active: i.active, updatedBy: me.name, updatedAt: now }
      if (old && old.label !== fields.label) {
        // Records hold the label, so a new name follows them.
        for (const a of s.accounts) if (i.kind === 'source' && a.source === old.label) a.source = fields.label
        for (const o of s.opportunities) if (i.kind === 'lost_reason' && o.lost?.reason === old.label) o.lost.reason = fields.label
      }
      const m = old ?? { ...fields, id: `mst-${seq('master')}` }
      if (old) Object.assign(old, fields)
      else s.master.push(m)
      return done('sales-master', { id: m.id, code: fields.code }, `Saved ${fields.label} in ${MASTER.map[i.kind].toLowerCase()}`)
    },
    deleteMaster(i) {
      const m = findById(s.master, i.id, 'master record')
      state(!FIXED_MASTER.includes(m.kind), 'The sales flow needs it. Switch it off instead.')
      const used = masterUsage(s, m)
      state(used === 0, `${used} records use it. Switch it off instead.`)
      state(s.master.some((x) => x.kind === m.kind && x.id !== m.id && x.active), 'Keep at least one item active.')
      s.master = s.master.filter((x) => x.id !== m.id)
      return done('sales-master', m, `Deleted ${m.label} from ${MASTER.map[m.kind].toLowerCase()}`)
    },
    deleteSpace(i) {
      const x = findById(s.spaces, i.id, 'space')
      villa(x.villaId)
      state(!s.holds.some((h) => h.spaceId === x.id), 'Groups hold it. Switch it off instead.')
      s.spaces = s.spaces.filter((y) => y.id !== x.id)
      return done('sales-space', { id: x.id, code: x.name }, `Deleted ${x.name}`)
    },
    deleteSeat(i) {
      const x = findById(s.seats, i.id, 'seat')
      const owned: readonly { ownerId: string | null }[] = [...s.accounts, ...s.activities, ...s.opportunities, ...s.groups, ...s.contracts]
      state(!owned.some((r) => r.ownerId === x.id) && !s.actionPlans.some((p) => p.picId === x.id) && !s.seats.some((y) => y.managerId === x.id), `${x.name} has records or a team. Disable them and hand the accounts over instead.`)
      s.seats = s.seats.filter((y) => y.id !== x.id)
      s.targets = s.targets.filter((t) => t.seatId !== x.id)
      return done('sales-seat', { id: x.id, code: x.name }, `Removed ${x.name} from the sales team`)
    },

    syncConnector(i) {
      refuse({ villaId: !i.villaId && 'Pick the property.', connector: !(i.connector in CONNECTOR_INFO) && 'Pick the connector.', to: i.to < i.from && 'The range ends before it starts.' })
      return sync(i, null)
    },
    retryRun(i) {
      const r = findById(s.runs, i.id, 'run')
      state(r.status !== 'success', 'That run had no error.')
      return sync({ ...r, at: '' }, r.id)
    },
    saveMapping(i) {
      refuse({ villaId: !i.villaId && 'Pick the property.', externalId: (short(i.externalId, 2) && 'Enter the profile number.') || (s.mappings.some((m) => m.id !== i.id && m.connector === i.connector && m.villaId === i.villaId && m.externalId === i.externalId.trim()) && 'That profile is mapped at this property already.'), accountId: !i.accountId && 'Pick the account.', to: i.to < i.from && 'The end is on or after the start.' })
      villa(i.villaId)
      const { id, ...fields } = i
      const clean = { ...fields, externalId: i.externalId.trim() }
      const old = id ? findById(s.mappings, id, 'mapping') : null
      const m = old ?? { ...clean, id: `map-${seq('mapping')}` }
      if (old) Object.assign(old, clean)
      else s.mappings.push(m)
      return done('sales-sync', { id: m.id, code: clean.externalId }, `Mapped ${clean.externalId} to ${s.accounts.find((a) => a.id === i.accountId)?.name ?? 'an account'}`)
    },
    deleteMapping(i) {
      const m = findById(s.mappings, i.id, 'mapping')
      villa(m.villaId)
      s.mappings = s.mappings.filter((x) => x.id !== m.id)
      return done('sales-sync', { id: m.id, code: m.externalId }, `Removed mapping ${m.externalId}`)
    },

    saveTemplate(i) {
      const current = i.id ? templateOf(i.id) : null
      refuse(templateErrors(i.template))
      villa(i.template.villaId)
      state(!current || current.villaId === i.template.villaId, 'A template stays with its property. Copy it for another one.')
      const siblings = s.templates.filter((t) => t.villaId === i.template.villaId && t.id !== i.id)
      refuse({ name: siblings.some((t) => t.name.toLowerCase() === i.template.name.trim().toLowerCase()) && 'This property has a template with that name.' })
      const id = current?.id ?? `qtp-${seq('template')}`
      const saved = { ...structuredClone(i.template), name: i.template.name.trim(), companyName: i.template.companyName.trim(), id, updatedBy: me.name, updatedAt: now }
      if (current) Object.assign(current, saved)
      else s.templates.push(saved)
      // A property always has one default.
      if (saved.isDefault || !siblings.some((t) => t.isDefault)) makeDefault(id)
      return done('sales-template', { id, code: saved.name }, `Saved template ${saved.name}`)
    },
    setDefaultTemplate(i) {
      const t = templateOf(i.id)
      makeDefault(t.id)
      return done('sales-template', { id: t.id, code: t.name }, `${t.name} is the default now`)
    },
    deleteTemplate(i) {
      const t = templateOf(i.id)
      const used = s.opportunities.filter((o) => isOpen(o) && o.quote?.templateId === t.id).length
      state(used === 0, `${used} open ${used === 1 ? 'deal uses' : 'deals use'} this template. Pick another one there first.`)
      state(!t.isDefault || !s.templates.some((x) => x.villaId === t.villaId && x.id !== t.id), 'Make another template of this property the default first.')
      s.templates = s.templates.filter((x) => x.id !== t.id)
      return done('sales-template', { id: t.id, code: t.name }, `Deleted template ${t.name}`)
    },
  }
}

