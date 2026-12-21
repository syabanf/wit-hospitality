import { addDays, daysBetween, type IsoDate } from '@/lib/dates'
import { plural } from '@/lib/format'
import type { Attachment } from '../attachment'
import { findById, RuleError } from '../errors'
import {
  ACCOUNT_STATUS,
  ACTIVITY_TYPE,
  AVAILABILITY,
  CAMPAIGN_STATUS,
  contractStatusText,
  DECISION,
  GROUP_STATUS,
  isRateDeal,
  OUTCOME,
  PLATFORM_MAX,
  POSITION,
  STAGE,
  type ActionPlan,
  type ActivityType,
  type BeoLine,
  type Campaign,
  type DealType,
  type Decision,
  type DisplacementInput,
  type Entry,
  type EventType,
  type Opportunity,
  type Outcome,
  type Position,
  type RateLine,
  type ReportSchedule,
  type SalesAccount,
  type SalesContract,
  type SalesContractType,
  type SalesGroup,
  type SalesSegment,
  type SalesSettings,
  type SalesState,
  type Target,
  type Tier,
  type Seat,
  type Availability,
  type CampaignResult,
  type Priority,
  type Review,
  type RoomingInput,
  masterLabels,
} from './model'
import { badEmail, refuse, SalesInputError, short, state, whole, type Errors } from './checks'
import { EDIT_POSITIONS, editCommands, type EditCommands } from './edits'
import { commandsOf, flag, override, type DataScope, type Permit, type Resource } from './permissions'
import { discountIssue, quoteDocument, quoteErrors, quotesRates, quoteTotals, quoteUntil, type Quote } from './quotation'
import { displacement, displacementIssues, duplicatesOf, holdClash, holdsRooms, isOpen, latestDisplacement, pickedUp, proposalBlocker, received, roomsHeld, setStage, visibleSeats, weekOf } from './rules'

export { SalesInputError }

export interface LeadInput {
  name: string
  segment: SalesSegment
  city: string
  npwp: string
  source: string
  villaId: string
  contactName: string
  contactPosition: string
  email: string
  phone: string
  birthday: IsoDate | null
  enquiry: string
  /** Who gets the lead; a sales executive always keeps their own. */
  ownerId?: string | null
}
export interface ActivityInput {
  type: ActivityType
  accountId: string
  contactId: string | null
  at: string
  objective: string
  priority: Priority
}
export interface OpportunityInput {
  name: string
  accountId: string
  type: DealType
  villaId: string
  from: IsoDate
  to: IsoDate
  rooms: number
  pax: number
  value: number
  expectedClose: IsoDate
}
export interface GroupInput {
  name: string
  accountId: string
  opportunityId: string | null
  villaId: string
  type: EventType
  start: string
  end: string
  pax: number
  rooms: number
  fbNeeds: string
  budget: number
}
export interface ContractInput {
  accountId: string
  opportunityId: string | null
  villaId: string
  type: SalesContractType
  from: IsoDate
  to: IsoDate
  commitment: number
  lines: RateLine[]
  releaseDays: number
  blackout: string
  blackouts: SalesContract['blackouts']
  cancellation: string
  payment: string
  justification: string
}
export type ReviewInput = Pick<Review, 'platform' | 'villaId' | 'score' | 'text' | 'sentiment' | 'topics' | 'at' | 'accountId'>
export type ScheduleInput = Omit<ReportSchedule, 'id' | 'runs'>
export type CampaignInput = Pick<Campaign, 'name' | 'villaIds' | 'objective' | 'segment' | 'channels' | 'budget' | 'from' | 'to' | 'targetRevenue' | 'promoCode'>

type Id = { id: string }

/** Every change the sales module makes, by name, with what it needs. */
export interface SalesCommands extends EditCommands {
  createLead: LeadInput
  editAccount: Id & Pick<SalesAccount, 'name' | 'segment' | 'city' | 'npwp' | 'source' | 'villaId'>
  addContact: Id & { name: string; position: string; email: string; phone: string; birthday: IsoDate | null }
  qualifyAccount: Id & { potentialNights: number; miceNeeds: string; routineMice: boolean; tier: Tier; result: 'active' | 'closed'; creditDays: number; creditReason: string }
  assignOwner: Id & { ownerId: string; reason: string }
  requestCredit: Id & { days: number; reason: string }
  decideCredit: Id & { approve: boolean; days: number }
  planReactivation: Id & { method: string; due: IsoDate }
  finishReactivation: Id & { result: 'active' | 'closed'; note: string }
  mergeAccounts: { keepId: string; closeId: string; reason: string }
  importLeads: { rows: LeadInput[] }

  planActivity: ActivityInput
  checkIn: Id & { lat: number; lng: number; photo: Attachment | null }
  logOutcome: Id & { outcome: Outcome; result: string; action: string; due: IsoDate; time: string }
  completeFollowUp: Id & { note: string }
  moveFollowUp: Id & { due: IsoDate; time: string; reason: string }
  claimExpense: Id & { amount: number; receipt: Attachment | null }
  decideExpense: Id & { approve: boolean }
  submitWeek: { week: IsoDate }
  reviewWeek: { ownerId: string; week: IsoDate; approve: boolean; note: string }

  createOpportunity: OpportunityInput
  recordAvailability: Id & { status: Availability; free: number; alternatives: string; note: string }
  saveQuote: Id & { quote: Quote }
  /** A deal with a quotation takes its value from the lines and ignores `value`. */
  sendProposal: Id & { value: number; file: Attachment | null }
  negotiate: Id & { rate: number; inclusions: string; payment: string; discountPct: number; discountReason: string }
  decideDiscount: Id & { approve: boolean; reason: string }
  holdOption: Id & { optionDate: IsoDate }
  winOpportunity: Id & { confirmation: string; file: Attachment | null; depositRef: string }
  loseOpportunity: Id & { reason: string; note: string }

  createGroup: GroupInput
  saveDisplacement: Id & DisplacementInput
  decideDisplacement: Id & { decision: Decision; reason: string }
  holdSpace: { groupId: string; spaceId: string; start: string; end: string; pax: number }
  releaseSpace: Id
  holdGroup: Id & { optionDate: IsoDate }
  addPayment: Id & { due: IsoDate; amount: number }
  receivePayment: Id & { paymentId: string; amount: number; receivedOn: IsoDate; evidence: string }
  attachGroupContract: Id & { file: Attachment }
  confirmGroup: Id
  saveBeo: Id & { menu: string; setup: string; av: string; schedule: BeoLine[] }
  signBeo: Id & { file: Attachment; signedOn: IsoDate }
  addRooming: Id & RoomingInput
  removeRooming: Id & { rowId: string }
  cutOff: Id & { action: 'release' | 'extend'; cutoff: IsoDate }
  recordAttrition: Id & { rooms: number; charge: number; clause: string }
  actualizeGroup: Id
  invoiceGroup: Id & { number: string; amount: number }
  closeGroup: Id & { feedback: string }
  cancelGroup: Id & { reason: string }

  createContract: ContractInput
  editContract: Id & ContractInput
  submitContract: Id
  approveContract: Id
  returnContract: Id & { reason: string }
  activateContract: Id & { file: Attachment; signedOn: IsoDate; rateCode: string }
  reviseContract: Id & { kind: 'addendum' | 'renewal' }

  createCampaign: CampaignInput
  approveCampaign: Id & { part: 'budget' | 'rate' }
  startCampaign: Id
  endCampaign: Id
  recordResults: Id & CampaignResult
  handOffLead: Id & LeadInput
  evaluateCampaign: Id & { decision: 'continue' | 'change' | 'stop'; note: string }

  addReview: ReviewInput
  replyReview: Id & { text: string }
  escalateReview: Id & { department: string; pic: string }
  resolveReview: Id & { action: string }

  resolveAlert: { key: string; note: string }
  addActionPlan: Omit<ActionPlan, 'id' | 'done'>
  completeActionPlan: Id & { note: string }
  saveSchedule: ScheduleInput
  toggleSchedule: Id
  saveTargets: { targets: Target[] }
  saveSettings: SalesSettings
  /** The reason goes with a handover when someone leaves. */
  saveSeat: Omit<Seat, 'id' | 'lastSeenOn'> & { id: string | null; handOverTo: string | null; reason: string }
  savePermits: { position: Position; cells: Record<string, boolean>; scope: DataScope; reason: string }
  /** Notes a download in the audit trail. */
  logExport: { report: string; rows: number; reason: string }
  saveSpace: { id: string | null; villaId: string; name: string; capacity: number; active: boolean }
}
export type SalesCommand = keyof SalesCommands

const SELL: readonly Position[] = ['sales_executive', 'sales_manager', 'dosm']
const LEAD: readonly Position[] = ['sales_manager', 'dosm']
const GROUPS: readonly Position[] = [...SELL, 'banquet', 'reservation', 'revenue']
const MARKET: readonly Position[] = ['marketing', 'dosm']
const ANYONE: readonly Position[] = POSITION.keys.filter((p) => p !== 'owner')

/** Who may run each command. A sales admin (the console's owner and administrator) may run all of them. */
const COMMAND_POSITIONS: Record<SalesCommand, readonly Position[]> = {
  ...EDIT_POSITIONS,
  createLead: [...SELL, 'marketing'],
  editAccount: SELL,
  addContact: SELL,
  qualifyAccount: SELL,
  assignOwner: LEAD,
  requestCredit: SELL,
  decideCredit: ['finance'],
  planReactivation: SELL,
  finishReactivation: SELL,
  mergeAccounts: LEAD,
  importLeads: [],
  planActivity: SELL,
  checkIn: SELL,
  logOutcome: SELL,
  completeFollowUp: SELL,
  moveFollowUp: SELL,
  claimExpense: SELL,
  decideExpense: ['finance'],
  submitWeek: SELL,
  reviewWeek: LEAD,
  createOpportunity: SELL,
  recordAvailability: [...SELL, 'revenue', 'reservation'],
  saveQuote: SELL,
  sendProposal: SELL,
  negotiate: SELL,
  decideDiscount: ['dosm'],
  holdOption: [...SELL, 'reservation'],
  winOpportunity: SELL,
  loseOpportunity: SELL,
  createGroup: SELL,
  saveDisplacement: ['revenue'],
  decideDisplacement: ['dosm'],
  holdSpace: GROUPS,
  releaseSpace: GROUPS,
  holdGroup: [...SELL, 'reservation', 'banquet'],
  addPayment: ['finance', ...SELL],
  receivePayment: ['finance'],
  attachGroupContract: SELL,
  confirmGroup: [...SELL, 'finance'],
  saveBeo: ['banquet'],
  signBeo: ['banquet', ...SELL],
  addRooming: ['reservation', ...SELL],
  removeRooming: ['reservation', ...SELL],
  cutOff: ['revenue', ...SELL],
  recordAttrition: ['finance', ...SELL],
  actualizeGroup: ['banquet', 'reservation', ...SELL],
  invoiceGroup: ['finance'],
  closeGroup: ['finance', ...SELL],
  cancelGroup: LEAD,
  createContract: SELL,
  editContract: SELL,
  submitContract: SELL,
  approveContract: ['dosm', 'gm'],
  returnContract: ['dosm', 'gm'],
  activateContract: SELL,
  reviseContract: SELL,
  createCampaign: MARKET,
  approveCampaign: ['dosm', 'revenue'],
  startCampaign: MARKET,
  endCampaign: MARKET,
  recordResults: MARKET,
  handOffLead: MARKET,
  evaluateCampaign: MARKET,
  addReview: MARKET,
  replyReview: MARKET,
  escalateReview: MARKET,
  resolveReview: ['banquet', ...MARKET],
  resolveAlert: ANYONE,
  addActionPlan: [...LEAD, 'revenue', 'gm'],
  completeActionPlan: ANYONE,
  saveSchedule: ['dosm', 'gm'],
  toggleSchedule: ['dosm', 'gm'],
  saveTargets: ['dosm', 'finance'],
  saveSettings: ['dosm'],
  saveSeat: ['dosm'],
  savePermits: ['dosm'],
  logExport: POSITION.keys,
  saveSpace: ['dosm', 'banquet'],
}
const byDefault = (position: Position, command: SalesCommand) => position === 'admin' || COMMAND_POSITIONS[command].includes(position)
/** The flow says who runs a command; the permission matrix can take it away or hand it out. An administrator always may. */
export const mayRun = (me: Pick<Seat, 'position'>, command: SalesCommand, permits: SalesState['permits'] = {}) => (me.position === 'admin' ? true : (override(permits, me.position, command) ?? byDefault(me.position, command)))
/** Whether the flow itself opens a cell of the matrix for a position. */
export const defaultPermit = (position: Position, resource: Resource, permit: Permit) => (permit === 'read' || permit === 'export' ? flag({}, position, resource, permit) : commandsOf(resource, permit).some((c) => byDefault(position, c)))

/** A larger download needs a reason. */
export const EXPORT_FREE_ROWS = 500

export interface CommandContext {
  me: Seat
  today: IsoDate
  /** ISO date-time. */
  now: string
  /** Whether the person may work at the property. */
  inScope: (villaId: string) => boolean
}
/** What changed, for the audit trail and the page to open. */
export interface CommandResult {
  id: string
  entity: string
  code: string
  summary: string
}

export function leadErrors(i: LeadInput): Errors {
  return {
    name: short(i.name) && 'Enter the company name.',
    city: short(i.city, 2) && 'Enter the city.',
    source: !i.source && 'Pick where the lead came from.',
    villaId: !i.villaId && 'Pick the main property.',
    contactName: short(i.contactName, 2) && 'Enter the contact’s name.',
    contactPosition: short(i.contactPosition, 2) && 'Enter their position.',
    email: i.email.trim() ? badEmail(i.email) && 'Enter a valid email address.' : !i.phone.trim() && 'Enter an email or a phone number.',
  }
}

/**
 * Applies one command to the state. It checks the position, the property and the owner first, then
 * the rules of the business flow, and throws before it changes anything.
 */
export function runSalesCommand<K extends SalesCommand>(s: SalesState, name: K, input: SalesCommands[K], ctx: CommandContext): CommandResult {
  const { me, today, now } = ctx
  if (!mayRun(me, name, s.permits)) throw new RuleError('FORBIDDEN', `${POSITION.map[me.position]} cannot do this.`)
  const seats = visibleSeats(me, s.seats, s.scopes)

  const seq = (key: string) => (s.next[key] = (s.next[key] ?? 1) + 1) - 1
  const code = (prefix: string, key: string) => `${prefix}-${String(seq(key)).padStart(3, '0')}`
  const note = (record: { history: Entry[] }, label: string, text = '') => record.history.push({ at: now, by: me.name, label, note: text.trim() })
  const done = (entity: string, record: { id: string; code: string }, summary: string): CommandResult => ({ id: record.id, entity, code: record.code, summary })
  const reach = <T extends { villaId: string; ownerId?: string | null }>(r: T): T => {
    if (!ctx.inScope(r.villaId)) throw new RuleError('FORBIDDEN', 'That property is outside your scope.')
    if (seats && r.ownerId && !seats.has(r.ownerId)) throw new RuleError('FORBIDDEN', 'Someone outside your team owns this record.')
    return r
  }
  const villa = (villaId: string) => {
    if (!ctx.inScope(villaId)) throw new SalesInputError({ villaId: 'Pick a property in your scope.' })
  }
  const accountOf = (id: string) => reach(findById(s.accounts, id, 'account'))
  const activityOf = (id: string) => {
    const a = findById(s.activities, id, 'activity')
    if (seats && !seats.has(a.ownerId)) throw new RuleError('FORBIDDEN', 'Someone outside your team owns this activity.')
    return a
  }
  const dealOf = (id: string) => reach(findById(s.opportunities, id, 'opportunity'))
  const groupOf = (id: string) => reach(findById(s.groups, id, 'group'))
  const contractOf = (id: string) => reach(findById(s.contracts, id, 'contract'))
  const campaignOf = (id: string) => reach(findById(s.campaigns, id, 'campaign'))
  const reviewOf = (id: string) => reach(findById(s.reviews, id, 'review'))
  /** The account a new deal, group or contract hangs on: qualified and open. */
  const sellable = (id: string) => {
    if (!id) throw new SalesInputError({ accountId: 'Pick the account.' })
    const a = accountOf(id)
    state(a.status === 'active' || a.status === 'dormant', `${a.name} is ${ACCOUNT_STATUS.map[a.status].toLowerCase()}. Qualify the account first.`)
    return a
  }

  function newLead(i: LeadInput): SalesAccount {
    const id = `sac-${seq('account')}`
    const a: SalesAccount = {
      id,
      code: `ACC-${id.slice(4).padStart(3, '0')}`,
      name: i.name.trim(),
      segment: i.segment,
      city: i.city.trim(),
      npwp: i.npwp.trim(),
      source: i.source,
      villaId: i.villaId,
      ownerId: me.position === 'sales_executive' ? me.id : (s.seats.find((x) => x.id === i.ownerId && x.active)?.id ?? null),
      tier: null,
      status: 'new',
      contacts: [{ id: `${id}-c1`, name: i.contactName.trim(), position: i.contactPosition.trim(), email: i.email.trim(), phone: i.phone.trim(), birthday: i.birthday }],
      enquiry: i.enquiry.trim(),
      potentialNights: 0,
      miceNeeds: '',
      routineMice: false,
      credit: null,
      createdOn: today,
      activatedOn: null,
      reactivation: null,
      mergedInto: null,
      ledgerAccountId: null,
      history: [],
    }
    note(a, 'Lead recorded', `From ${i.source}`)
    s.accounts.push(a)
    return a
  }

  function newDeal(i: OpportunityInput, ownerId: string): Opportunity {
    const o: Opportunity = { ...i, id: `opp-${s.next.opportunity ?? 1}`, code: code('OPP', 'opportunity'), name: i.name.trim(), ownerId, stage: 'prospect', stageSince: today, availability: null, quote: null, proposals: [], terms: null, discount: null, optionDate: null, confirmation: '', confirmationFile: null, depositRef: '', lost: null, closedOn: null, groupId: null, contractId: null, history: [] }
    note(o, 'Created', STAGE.map.prospect)
    s.opportunities.push(o)
    return o
  }

  function moveDeal(o: Opportunity, to: Opportunity['stage'], text = '') {
    const from = o.stage
    setStage(o, to, today)
    note(o, `${STAGE.map[from]} to ${STAGE.map[to]}`, text)
  }

  const activityErrors = (i: ActivityInput): Errors => ({ accountId: !i.accountId && 'Pick the account.', at: !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(i.at) && 'Pick the day and time.' })
  const dealErrors = (i: Omit<OpportunityInput, 'accountId'>): Errors => ({ name: short(i.name) && 'Name the deal.', from: !i.from && 'Pick the first day.', to: (!i.to || i.to <= i.from) && 'The end is after the start.', value: whole(i.value) && 'Enter the value.', rooms: whole(i.rooms) && 'Zero or more.', pax: whole(i.pax) && 'Zero or more.', expectedClose: !i.expectedClose && 'Pick when you expect to close.' })
  const groupErrors = (i: Omit<GroupInput, 'accountId' | 'opportunityId'>): Errors => ({ name: short(i.name) && 'Name the event.', start: !i.start && 'Pick the start.', end: (!i.end || i.end <= i.start) && 'The end is after the start.', pax: whole(i.pax, 1) && 'Enter the number of people.', rooms: (whole(i.rooms) || (i.type === 'group' && i.rooms < 10)) && 'A group stay starts at 10 rooms a night.' })
  const roomingErrors = (g: SalesGroup, i: RoomingInput, free: number): Errors => ({ guest: short(i.guest, 2) && 'Enter the guest’s name.', roomType: !i.roomType && 'Pick the room type.', to: ((!i.to || i.to <= i.from) && 'Check-out is after check-in.') || ((i.from < addDays(g.start.slice(0, 10), -1) || i.to > addDays(g.end.slice(0, 10), 1)) && 'Stay within a day of the event.'), rooms: (whole(i.rooms, 1) && 'At least one room.') || (i.rooms > free && `The block has ${free} rooms left.`) })
  const campaignErrors = (i: CampaignInput): Errors => ({ name: short(i.name) && 'Name the campaign.', villaIds: i.villaIds.length === 0 && 'Pick at least one property.', channels: i.channels.length === 0 && 'Pick at least one channel.', budget: whole(i.budget) && 'Zero or more.', from: i.from < addDays(today, 14) && 'Plan it at least 14 days ahead.', to: i.to <= i.from && 'The end is after the start.', targetRevenue: i.objective === 'booking' && whole(i.targetRevenue, 1) && 'Enter the revenue you aim for.', promoCode: i.objective === 'booking' && short(i.promoCode) && 'Enter the promo code.' })
  const reviewErrors = (i: ReviewInput): Errors => ({ score: !(i.score > 0 && i.score <= PLATFORM_MAX[i.platform]) && `1 to ${PLATFORM_MAX[i.platform]}.`, text: short(i.text) && 'Paste the review.', at: (!i.at || i.at.slice(0, 10) > today) && 'Pick when it came in.' })
  const planErrors = (i: Omit<ActionPlan, 'id' | 'done'>): Errors => ({ notes: short(i.notes) && 'Write the meeting notes.', action: short(i.action) && 'Write the action.', picId: !s.seats.some((x) => x.id === i.picId) && 'Pick who does it.', due: i.due < i.date && 'Due on or after the meeting.' })
  const scheduleErrors = (i: ScheduleInput): Errors => ({ recipients: !/^[^\s@]+@[^\s@]+\.[^\s@]+(\s*,\s*[^\s@]+@[^\s@]+\.[^\s@]+)*$/.test(i.recipients.trim()) && 'Email addresses, separated by commas.', time: !/^\d{2}:\d{2}$/.test(i.time) && 'Pick the time.' })

  function contractErrors(i: ContractInput): Errors {
    return {
      accountId: !i.accountId && 'Pick the account.',
      from: !i.from && 'Pick the first day.',
      to: (!i.to || i.to <= i.from) && 'The end date is after the start.',
      commitment: whole(i.commitment) && 'Enter the room nights, zero or more.',
      lines: (i.lines.length === 0 || i.lines.some((l) => !l.roomType || !(l.rate > 0) || l.allotment < 0)) && 'Every rate line needs a room type and a rate.',
      blackouts: i.blackouts.some((b) => !b.from || b.to < b.from || b.from < i.from || b.to > i.to) && 'Every blackout has a first and last day inside the contract.',
      cancellation: short(i.cancellation) && 'Write the cancellation terms.',
      payment: short(i.payment) && 'Write the payment terms.',
    }
  }
  const cleanContract = (i: ContractInput): ContractInput => ({ ...i, lines: i.lines.map((l) => ({ ...l })), blackouts: i.blackouts.map((b) => ({ ...b })), blackout: i.blackout.trim(), cancellation: i.cancellation.trim(), payment: i.payment.trim(), justification: i.justification.trim() })

  function newContract(i: ContractInput, ownerId: string, base?: SalesContract): SalesContract {
    const c: SalesContract = { ...cleanContract(i), id: `sct-${seq('contractId')}`, code: base?.code ?? code('CTR', 'contract'), version: base ? base.version + 1 : 1, previousId: base?.id ?? null, ownerId, status: 'draft', signed: null, signedOn: null, rateCode: base?.rateCode ?? '', approvals: [], submittedOn: null, pms: null, history: [] }
    note(c, 'Draft', base ? `From version ${base.version}` : '')
    s.contracts.push(c)
    return c
  }

  const signer = (c: SalesContract) => {
    const step = c.status === 'waiting_dos' ? 'dos' : c.status === 'waiting_gm' ? 'gm' : null
    if (!step) throw new RuleError('SALES_INVALID_STATE', `${c.code} is ${contractStatusText(c.status)} and waits for nobody.`)
    const need: Position = step === 'dos' ? 'dosm' : 'gm'
    if (me.position !== 'admin' && me.position !== need) throw new RuleError('APPROVAL_ROLE', `This step belongs to the ${POSITION.map[need]}.`)
    return step
  }

  const run: { [C in SalesCommand]: (i: SalesCommands[C]) => CommandResult } = {
    ...editCommands({ s, ctx, seq, note, done, villa, accountOf, activityOf, dealOf, groupOf, contractOf, campaignOf, reviewOf, errors: { deal: dealErrors, group: groupErrors, campaign: campaignErrors, review: reviewErrors, plan: planErrors, schedule: scheduleErrors, activity: activityErrors, rooming: roomingErrors } }),
    createLead(i) {
      refuse({ ...leadErrors(i), birthday: i.birthday !== null && i.birthday > today && 'A birthday lies in the past.' })
      villa(i.villaId)
      const a = newLead(i)
      return done('sales-account', a, `Recorded lead ${a.name}`)
    },
    editAccount(i) {
      refuse({ name: short(i.name) && 'Enter the company name.', city: short(i.city, 2) && 'Enter the city.' })
      villa(i.villaId)
      const a = accountOf(i.id)
      Object.assign(a, { name: i.name.trim(), segment: i.segment, city: i.city.trim(), npwp: i.npwp.trim(), source: i.source, villaId: i.villaId })
      note(a, 'Profile changed')
      return done('sales-account', a, `Edited ${a.name}`)
    },
    addContact(i) {
      refuse({ name: short(i.name, 2) && 'Enter the contact’s name.', position: short(i.position, 2) && 'Enter their position.', email: i.email.trim() ? badEmail(i.email) && 'Enter a valid email address.' : !i.phone.trim() && 'Enter an email or a phone number.', birthday: i.birthday !== null && i.birthday > today && 'A birthday lies in the past.' })
      const a = accountOf(i.id)
      a.contacts.push({ id: `${a.id}-c${seq('contact')}`, name: i.name.trim(), position: i.position.trim(), email: i.email.trim(), phone: i.phone.trim(), birthday: i.birthday })
      note(a, 'Contact added', i.name)
      return done('sales-account', a, `Added a contact to ${a.name}`)
    },
    qualifyAccount(i) {
      const a = accountOf(i.id)
      refuse({ potentialNights: whole(i.potentialNights) && 'Enter the room nights a year, zero or more.', creditDays: i.creditDays > 120 && '1 to 120 days.', creditReason: i.creditDays > 0 && short(i.creditReason) && 'Say why they need credit.' })
      state(a.status === 'new' || a.status === 'active', `${a.name} is ${ACCOUNT_STATUS.map[a.status].toLowerCase()}.`)
      state(i.result === 'closed' || a.ownerId !== null, 'Assign an owner before the account becomes active.')
      Object.assign(a, { potentialNights: i.potentialNights, miceNeeds: i.miceNeeds.trim(), routineMice: i.routineMice, tier: i.tier, status: i.result })
      if (i.result === 'active') a.activatedOn ??= today
      note(a, i.result === 'active' ? 'Qualified' : 'Closed', `Tier ${i.tier}, ${i.potentialNights} room nights a year`)
      if (i.creditDays > 0 && a.credit?.status !== 'pending') {
        a.credit = { days: i.creditDays, reason: i.creditReason.trim(), status: 'pending', approvedDays: null, decidedBy: null }
        note(a, 'Credit requested', `${i.creditDays} days`)
      }
      return done('sales-account', a, `Qualified ${a.name} as ${ACCOUNT_STATUS.map[i.result].toLowerCase()}, tier ${i.tier}`)
    },
    assignOwner(i) {
      const a = accountOf(i.id)
      const to = s.seats.find((x) => x.id === i.ownerId && x.active)
      refuse({ ownerId: !to && 'Pick an active salesperson.', reason: a.ownerId !== null && short(i.reason) && 'Say why the owner changes.' })
      const before = s.seats.find((x) => x.id === a.ownerId)?.name
      a.ownerId = to!.id
      note(a, before ? 'Owner changed' : 'Owner assigned', before ? `${before} to ${to!.name}: ${i.reason}` : to!.name)
      return done('sales-account', a, `${a.name} belongs to ${to!.name}`)
    },
    requestCredit(i) {
      refuse({ days: (whole(i.days, 1) || i.days > 120) && '1 to 120 days.', reason: short(i.reason) && 'Say why they need credit.' })
      const a = accountOf(i.id)
      state(a.credit?.status !== 'pending', 'Finance already has a request to decide.')
      a.credit = { days: i.days, reason: i.reason.trim(), status: 'pending', approvedDays: null, decidedBy: null }
      note(a, 'Credit requested', `${i.days} days`)
      return done('sales-account', a, `Asked for ${i.days} days credit for ${a.name}`)
    },
    decideCredit(i) {
      const a = accountOf(i.id)
      state(a.credit?.status === 'pending', 'There is no credit request to decide.')
      refuse({ days: i.approve && (whole(i.days, 1) || i.days > 120) && '1 to 120 days.' })
      Object.assign(a.credit!, { status: i.approve ? 'approved' : 'rejected', approvedDays: i.approve ? i.days : null, decidedBy: me.name })
      note(a, i.approve ? 'Credit approved' : 'Credit refused', i.approve ? `${i.days} days` : '')
      return done('sales-account', a, `${i.approve ? 'Approved' : 'Refused'} credit for ${a.name}`)
    },
    planReactivation(i) {
      const a = accountOf(i.id)
      state(a.status === 'dormant', `${a.name} is not dormant.`)
      refuse({ method: !i.method && 'Pick how you will win them back.', due: (i.due < today || i.due > addDays(today, s.settings.reactivationDays)) && `Pick a day within ${s.settings.reactivationDays} days.` })
      a.reactivation = { method: i.method, due: i.due }
      note(a, 'Reactivation planned', `${i.method}, by ${i.due}`)
      return done('sales-account', a, `Planned to win back ${a.name}`)
    },
    finishReactivation(i) {
      const a = accountOf(i.id)
      state(a.status === 'dormant', `${a.name} is not dormant.`)
      refuse({ note: short(i.note) && 'Write what the client said.' })
      a.status = i.result
      a.reactivation = null
      if (i.result === 'active') a.activatedOn = today
      note(a, i.result === 'active' ? 'Active again' : 'Closed', i.note)
      return done('sales-account', a, `${a.name} is ${ACCOUNT_STATUS.map[i.result].toLowerCase()} after reactivation`)
    },
    mergeAccounts(i) {
      refuse({ keepId: (!i.keepId || i.keepId === i.closeId) && 'Pick which account to keep.', reason: short(i.reason) && 'Say why they are the same company.' })
      const keep = accountOf(i.keepId)
      const gone = accountOf(i.closeId)
      state(!gone.mergedInto && !keep.mergedInto, 'One of them was merged already.')
      const refs: { accountId: string | null }[][] = [s.production, s.activities, s.opportunities, s.groups, s.contracts, s.reviews]
      for (const r of refs.flat()) if (r.accountId === gone.id) r.accountId = keep.id
      for (const c of s.campaigns) c.leadIds = [...new Set(c.leadIds.map((id) => (id === gone.id ? keep.id : id)))]
      const known = new Set(keep.contacts.map((c) => `${c.email}|${c.phone}`))
      for (const c of gone.contacts) if (!known.has(`${c.email}|${c.phone}`)) keep.contacts.push(c)
      keep.npwp ||= gone.npwp
      keep.ledgerAccountId ??= gone.ledgerAccountId
      gone.status = 'closed'
      s.mergeRequests = s.mergeRequests.filter((m) => m.accountId !== gone.id && m.otherId !== gone.id)
      for (const m of s.mappings) if (m.accountId === gone.id) m.accountId = keep.id
      gone.mergedInto = keep.id
      note(keep, 'Merged', `${gone.code} ${gone.name}: ${i.reason}`)
      note(gone, 'Merged', `Into ${keep.code} ${keep.name}`)
      return done('sales-account', keep, `Merged ${gone.code} into ${keep.code}`)
    },
    importLeads(i) {
      refuse({ rows: i.rows.length === 0 && 'No valid row to import.' })
      for (const r of i.rows) {
        refuse(leadErrors(r))
        villa(r.villaId)
      }
      const fresh = i.rows.filter((r, n) => duplicatesOf({ name: r.name, npwp: r.npwp, email: r.email, phone: r.phone }, s.accounts).length === 0 && i.rows.findIndex((x) => x.name.trim().toLowerCase() === r.name.trim().toLowerCase()) === n)
      state(fresh.length > 0, 'Every row is already on file.')
      const made = fresh.map(newLead)
      return done('sales-account', { id: made[0]!.id, code: 'import' }, `Imported ${plural(made.length, 'lead')}${made.length < i.rows.length ? `, skipped ${i.rows.length - made.length} already on file` : ''}`)
    },

    planActivity(i) {
      refuse(activityErrors(i))
      const account = accountOf(i.accountId)
      state(account.status !== 'closed', `${account.name} is closed.`)
      const a = { ...i, id: `act-${s.next.activity ?? 1}`, code: code('ACT', 'activity'), ownerId: me.id, objective: i.objective.trim(), checkIn: null, photo: null, outcome: null, result: '', doneAt: null, followUp: null, expense: null, opportunityId: null, createdAt: now, history: [] as Entry[] }
      note(a, 'Planned')
      s.activities.push(a)
      return done('sales-activity', a, `Planned a ${ACTIVITY_TYPE.map[a.type].toLowerCase()} with ${account.name}`)
    },
    checkIn(i) {
      const a = activityOf(i.id)
      state(!a.checkIn && !a.doneAt, 'This activity is checked in already.')
      state(a.type !== 'call', 'A call needs no check-in.')
      refuse({ location: (Math.abs(i.lat) > 90 || Math.abs(i.lng) > 180 || !Number.isFinite(i.lat) || !Number.isFinite(i.lng)) && 'The phone sent no valid location.' })
      a.checkIn = { at: now, lat: i.lat, lng: i.lng }
      a.photo = i.photo
      note(a, 'Checked in', `${i.lat.toFixed(4)}, ${i.lng.toFixed(4)}`)
      return done('sales-activity', a, `Checked in for ${a.code}`)
    },
    logOutcome(i) {
      const a = activityOf(i.id)
      state(!a.doneAt, 'The result is recorded already.')
      state(a.type !== 'visit' || a.checkIn !== null, 'Check in at the client before you record a visit.')
      refuse({ result: short(i.result) && 'Write what came out of it.', action: short(i.action) && 'Write the next step.', due: (!i.due || i.due < today) && 'Pick today or later.' })
      Object.assign(a, { outcome: i.outcome, result: i.result.trim(), doneAt: now, followUp: { action: i.action.trim(), due: i.due, time: i.time, doneAt: null, note: '' } })
      note(a, OUTCOME.map[i.outcome], i.result)
      if (i.outcome === 'opportunity') {
        const account = findById(s.accounts, a.accountId, 'account')
        const o = newDeal({ name: `${account.name}, ${a.objective || 'new business'}`, accountId: account.id, type: account.segment === 'corporate' || account.segment === 'villa_owner' ? 'corporate_rate' : account.segment === 'travel_agent' ? 'ta_rate' : account.segment, villaId: account.villaId, from: addDays(today, 30), to: addDays(today, 31), rooms: 0, pax: 0, value: 0, expectedClose: addDays(today, 30) }, a.ownerId)
        a.opportunityId = o.id
        note(a, 'Opportunity opened', o.code)
      }
      return done('sales-activity', a, `Recorded ${a.code}: ${OUTCOME.map[i.outcome]}`)
    },
    completeFollowUp(i) {
      const a = activityOf(i.id)
      state(a.followUp !== null && !a.followUp.doneAt, 'There is no open follow-up.')
      refuse({ note: short(i.note) && 'Write what you did.' })
      Object.assign(a.followUp!, { doneAt: now, note: i.note.trim() })
      note(a, 'Follow-up done', i.note)
      return done('sales-activity', a, `Finished the follow-up of ${a.code}`)
    },
    moveFollowUp(i) {
      const a = activityOf(i.id)
      state(a.followUp !== null && !a.followUp.doneAt, 'There is no open follow-up.')
      refuse({ due: (!i.due || i.due < today) && 'Pick today or later.', reason: short(i.reason) && 'Say why it moves.' })
      Object.assign(a.followUp!, { due: i.due, time: i.time })
      note(a, 'Follow-up moved', `To ${i.due}: ${i.reason}`)
      return done('sales-activity', a, `Moved the follow-up of ${a.code}`)
    },
    claimExpense(i) {
      const a = activityOf(i.id)
      state(a.type === 'entertainment', 'Only entertainment carries a claim.')
      state(!a.expense || a.expense.status === 'rejected', 'Finance has this claim already.')
      refuse({ amount: whole(i.amount, 1) && 'Enter the amount.', receipt: !i.receipt && 'Attach the receipt.' })
      a.expense = { amount: i.amount, receipt: i.receipt, status: 'submitted' }
      note(a, 'Expense claimed')
      return done('sales-activity', a, `Claimed the cost of ${a.code}`)
    },
    decideExpense(i) {
      const a = activityOf(i.id)
      state(a.expense?.status === 'submitted', 'There is no claim to decide.')
      a.expense!.status = i.approve ? 'approved' : 'rejected'
      note(a, i.approve ? 'Expense approved' : 'Expense refused')
      return done('sales-activity', a, `${i.approve ? 'Approved' : 'Refused'} the claim on ${a.code}`)
    },
    submitWeek(i) {
      const week = weekOf(i.week)
      state(s.activities.some((a) => a.ownerId === me.id && weekOf(a.at) === week), 'Plan at least one activity in that week first.')
      const old = s.weekPlans.find((p) => p.ownerId === me.id && p.week === week)
      state(old?.status !== 'approved', 'Your manager approved this week already.')
      if (old) Object.assign(old, { status: 'submitted', note: '' })
      else s.weekPlans.push({ ownerId: me.id, week, status: 'submitted', note: '' })
      return done('sales-week', { id: me.id, code: week }, `Submitted the plan for the week of ${week}`)
    },
    reviewWeek(i) {
      const p = s.weekPlans.find((x) => x.ownerId === i.ownerId && x.week === i.week)
      if (!p || p.status !== 'submitted' || (seats && !seats.has(i.ownerId))) throw new RuleError('SALES_INVALID_STATE', 'There is no submitted plan to review.')
      refuse({ note: !i.approve && short(i.note) && 'Say what to change.' })
      Object.assign(p, { status: i.approve ? 'approved' : 'returned', note: i.note.trim() })
      return done('sales-week', { id: i.ownerId, code: i.week }, `${i.approve ? 'Approved' : 'Returned'} the plan for the week of ${i.week}`)
    },

    createOpportunity(i) {
      const a = sellable(i.accountId)
      refuse(dealErrors(i))
      villa(i.villaId)
      const o = newDeal(i, me.position === 'sales_executive' ? me.id : (a.ownerId ?? me.id))
      return done('sales-opportunity', o, `Opened deal ${o.name}`)
    },
    recordAvailability(i) {
      const o = dealOf(i.id)
      state(isOpen(o), `${o.code} is ${STAGE.map[o.stage].toLowerCase()}.`)
      refuse({ free: whole(i.free) && 'Zero or more.', alternatives: i.status !== 'available' && short(i.alternatives) && 'Offer other dates, rooms or a property.' })
      o.availability = { status: i.status, free: i.free, alternatives: i.alternatives.trim(), note: i.note.trim(), at: now }
      note(o, `Availability: ${AVAILABILITY.map[i.status].toLowerCase()}`, `${i.free} rooms free`)
      return done('sales-opportunity', o, `Checked availability for ${o.code}`)
    },
    saveQuote(i) {
      const o = dealOf(i.id)
      state(o.stage === 'prospect' || o.stage === 'proposal' || o.stage === 'negotiation', `${o.code} is ${STAGE.map[o.stage].toLowerCase()}.`)
      refuse(quoteErrors(i.quote))
      const t = s.templates.find((x) => x.id === i.quote.templateId && x.villaId === o.villaId)
      refuse({ templateId: !t && 'Pick a template of this property.' })
      const printed = new Set(t!.accounts.map((a) => a.number))
      o.quote = { ...structuredClone(i.quote), notes: i.quote.notes.trim(), accounts: i.quote.accounts.filter((n) => printed.has(n)) }
      note(o, 'Quotation saved', `${o.quote.lines.length} lines, ${t!.name}`)
      return done('sales-opportunity', o, `Saved the quotation of ${o.code}`)
    },
    sendProposal(i) {
      const o = dealOf(i.id)
      state(o.stage === 'prospect' || o.stage === 'proposal' || o.stage === 'negotiation', `${o.code} is ${STAGE.map[o.stage].toLowerCase()}.`)
      const template = o.quote && s.templates.find((t) => t.id === o.quote!.templateId && t.villaId === o.villaId)
      state(!o.quote || Boolean(template), 'The template of this quotation is gone. Pick another one and save.')
      const value = o.quote && template && !quotesRates(o.type) ? quoteTotals(o.quote, template).net : i.value
      refuse({ value: whole(value, 1) && 'Enter the value of the offer.' })
      const why = proposalBlocker(o, s.groups) ?? (o.quote && discountIssue(o, o.quote.discountPct, s.settings.discountLimitPct))
      if (why) throw new RuleError('SALES_BLOCKED', why)
      state(o.availability !== null || isRateDeal(o.type), 'Check availability before the proposal goes out.')
      const version = o.proposals.length + 1
      const document = o.quote && template ? quoteDocument({ deal: o, account: s.accounts.find((a) => a.id === o.accountId), template, quote: o.quote, version, issued: today, until: quoteUntil(o, today), preparedBy: s.seats.find((x) => x.id === o.ownerId)?.name ?? me.name, depositPct: s.settings.depositPct }) : null
      o.proposals.push({ version, at: now, by: me.name, value, file: i.file, document })
      o.value = value
      if (o.stage === 'prospect') moveDeal(o, 'proposal', `Version ${o.proposals.length}`)
      else note(o, 'Proposal sent again', `Version ${o.proposals.length}`)
      return done('sales-opportunity', o, `Sent proposal version ${o.proposals.length} for ${o.code}`)
    },
    negotiate(i) {
      const o = dealOf(i.id)
      state(o.stage === 'proposal' || o.stage === 'negotiation', 'Send the proposal before you negotiate.')
      refuse({ rate: whole(i.rate, 1) && 'Enter the rate you agreed on.', payment: short(i.payment) && 'Write the payment terms.', discountPct: !(i.discountPct >= 0 && i.discountPct <= 100) && '0 to 100 percent.', discountReason: i.discountPct > s.settings.discountLimitPct && short(i.discountReason) && 'Say why the discount goes past the limit.' })
      o.terms = { rate: i.rate, inclusions: i.inclusions.trim(), payment: i.payment.trim() }
      const free = i.discountPct <= s.settings.discountLimitPct || me.position === 'dosm' || me.position === 'admin'
      o.discount = i.discountPct > 0 ? { pct: i.discountPct, reason: i.discountReason.trim(), status: free ? 'approved' : 'pending', decidedBy: free ? me.name : null } : null
      if (o.stage === 'proposal') moveDeal(o, 'negotiation')
      else note(o, 'Terms changed')
      if (o.discount?.status === 'pending') note(o, 'Discount waits for the DOSM', `${i.discountPct}%`)
      return done('sales-opportunity', o, `Recorded terms for ${o.code}`)
    },
    decideDiscount(i) {
      const o = dealOf(i.id)
      state(o.discount?.status === 'pending', 'There is no discount to decide.')
      refuse({ reason: !i.approve && short(i.reason) && 'Say why.' })
      Object.assign(o.discount!, { status: i.approve ? 'approved' : 'rejected', decidedBy: me.name })
      note(o, i.approve ? 'Discount approved' : 'Discount refused', i.reason)
      return done('sales-opportunity', o, `${i.approve ? 'Approved' : 'Refused'} ${o.discount!.pct}% on ${o.code}`)
    },
    holdOption(i) {
      const o = dealOf(i.id)
      state(o.stage === 'negotiation', 'Agree on the terms before you hold rooms.')
      state(o.discount?.status !== 'pending' && o.discount?.status !== 'rejected', 'The discount is not approved.')
      refuse({ optionDate: (!i.optionDate || i.optionDate < today || i.optionDate > o.from) && 'Pick a day from today up to arrival.' })
      o.optionDate = i.optionDate
      moveDeal(o, 'tentative', `Option until ${i.optionDate}`)
      return done('sales-opportunity', o, `Held ${o.code} until ${i.optionDate}`)
    },
    winOpportunity(i) {
      const o = dealOf(i.id)
      state(o.stage === 'tentative' || (isRateDeal(o.type) && o.stage === 'negotiation'), 'Hold the deal with an option date first.')
      state(!o.discount || o.discount.status === 'approved', 'The discount is not approved.')
      refuse({ confirmation: short(i.confirmation) && 'Write how the client confirmed.', depositRef: !isRateDeal(o.type) && short(i.depositRef, 2) && 'Enter the deposit reference.' })
      Object.assign(o, { confirmation: i.confirmation.trim(), confirmationFile: i.file, depositRef: i.depositRef.trim() })
      moveDeal(o, 'won', i.confirmation)
      return done('sales-opportunity', o, `Won ${o.code}`)
    },
    loseOpportunity(i) {
      const o = dealOf(i.id)
      state(isOpen(o), `${o.code} is ${STAGE.map[o.stage].toLowerCase()}.`)
      refuse({ reason: !masterLabels(s, 'lost_reason').includes(i.reason) && 'Pick the reason.', note: i.reason === 'Other' && short(i.note) && 'Write the reason.' })
      o.lost = { reason: i.reason, note: i.note.trim() }
      moveDeal(o, 'lost', i.reason)
      return done('sales-opportunity', o, `Lost ${o.code}: ${i.reason}`)
    },

    createGroup(i) {
      const a = sellable(i.accountId)
      const from = i.start.slice(0, 10)
      const to = i.end.slice(0, 10)
      refuse(groupErrors(i))
      villa(i.villaId)
      const deal = i.opportunityId ? dealOf(i.opportunityId) : null
      if (deal) state(deal.accountId === a.id && deal.villaId === i.villaId && !deal.groupId, 'That deal belongs to another account or property, or has a group already.')
      const g: SalesGroup = { ...i, id: `grp-s${s.next.group ?? 1}`, code: code('GRP', 'group'), name: i.name.trim(), fbNeeds: i.fbNeeds.trim(), ownerId: deal?.ownerId ?? a.ownerId ?? me.id, nights: i.rooms > 0 ? Math.max(1, daysBetween(from, to)) : 0, status: 'enquiry', displacements: [], optionDate: null, contract: null, beo: null, oldBeos: [], pms: null, rooming: [], cutoff: addDays(from, -s.settings.cutoffDays), released: 0, attrition: null, payments: [], invoice: null, feedback: '', history: [] }
      note(g, 'Enquiry recorded')
      s.groups.push(g)
      if (deal) {
        deal.groupId = g.id
        note(deal, 'Group opened', g.code)
      }
      return done('sales-group', g, `Opened group ${g.name}`)
    },
    saveDisplacement(i) {
      const g = groupOf(i.id)
      state(g.status === 'enquiry' || g.status === 'prospect', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      const { id: _id, ...d } = i
      refuse({ groupNights: whole(d.groupNights, 1) && 'At least one night.', transientNights: whole(d.transientNights, 1) && 'At least one night.', bar: whole(d.bar, 1) && 'Enter BAR above zero.', ...Object.fromEntries((['groupRooms', 'groupRate', 'groupFb', 'transientRooms', 'transientFbPct'] as const).map((k) => [k, whole(d[k]) && 'Zero or more.'])) })
      g.displacements.push({ ...d, version: g.displacements.length + 1, by: me.name, at: now, decision: null, reason: '', decidedBy: null })
      g.status = 'prospect'
      note(g, 'Displacement calculated', `Version ${g.displacements.length}, net ${displacement(d).net}`)
      return done('sales-group', g, `Calculated displacement for ${g.code}`)
    },
    decideDisplacement(i) {
      const g = groupOf(i.id)
      const d = latestDisplacement(g)
      if (!d || d.decision) throw new RuleError('SALES_INVALID_STATE', 'The Revenue Manager has to calculate displacement first.')
      const issues = displacementIssues(d, s.settings)
      refuse({ reason: short(i.reason) && (i.decision !== 'accept' ? 'Say why.' : issues.length > 0 && `${issues.join(' ')} Write why you accept it anyway.`) })
      Object.assign(d, { decision: i.decision, reason: i.reason.trim(), decidedBy: me.name })
      note(g, `Displacement: ${DECISION.map[i.decision]}`, i.reason)
      if (i.decision === 'decline') {
        g.status = 'cancelled'
        s.holds = s.holds.filter((h) => h.groupId !== g.id)
      }
      return done('sales-group', g, `${DECISION.map[i.decision]} on ${g.code}${i.decision === 'accept' && issues.length > 0 ? ', as an exception' : ''}`)
    },
    holdSpace(i) {
      const g = groupOf(i.groupId)
      state(g.status !== 'closed' && g.status !== 'cancelled' && g.status !== 'actualized', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      const space = s.spaces.find((x) => x.id === i.spaceId && x.active)
      refuse({ spaceId: (!space || space.villaId !== g.villaId) && 'Pick a space at the group’s property.', end: (!i.end || i.end <= i.start) && 'The end is after the start.', pax: (whole(i.pax, 1) && 'Enter the number of people.') || (space !== undefined && i.pax > space.capacity && `${space.name} seats ${space.capacity}.`) })
      const clash = holdClash(s.holds, i)
      if (clash) throw new RuleError('SPACE_TAKEN', `${space!.name} is held for ${s.groups.find((x) => x.id === clash.groupId)?.name ?? 'another group'} at that time.`)
      s.holds.push({ id: `hold-${seq('hold')}`, spaceId: i.spaceId, groupId: g.id, start: i.start, end: i.end, pax: i.pax })
      note(g, 'Space held', space!.name)
      return done('sales-group', g, `Held ${space!.name} for ${g.code}`)
    },
    releaseSpace(i) {
      const h = findById(s.holds, i.id, 'space hold')
      const g = groupOf(h.groupId)
      s.holds = s.holds.filter((x) => x.id !== h.id)
      note(g, 'Space released', s.spaces.find((x) => x.id === h.spaceId)?.name)
      return done('sales-group', g, `Released a space of ${g.code}`)
    },
    holdGroup(i) {
      const g = groupOf(i.id)
      state(g.status === 'prospect' || g.status === 'tentative', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      state(latestDisplacement(g)?.decision === 'accept', 'The DOSM has to accept the displacement first.')
      refuse({ optionDate: (!i.optionDate || i.optionDate < today || i.optionDate > g.start.slice(0, 10)) && 'Pick a day from today up to the event.' })
      g.optionDate = i.optionDate
      g.status = 'tentative'
      note(g, 'Tentative', `Option until ${i.optionDate}`)
      return done('sales-group', g, `Held ${g.code} until ${i.optionDate}`)
    },
    addPayment(i) {
      const g = groupOf(i.id)
      state(g.status !== 'closed' && g.status !== 'cancelled', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      refuse({ due: !i.due && 'Pick the due date.', amount: whole(i.amount, 1) && 'Enter the amount.' })
      g.payments.push({ id: `pay-${seq('payment')}`, due: i.due, amount: i.amount, received: 0, receivedOn: null, evidence: '' })
      note(g, 'Payment scheduled', i.due)
      return done('sales-group', g, `Scheduled a payment for ${g.code}`)
    },
    receivePayment(i) {
      const g = groupOf(i.id)
      const p = findById(g.payments, i.paymentId, 'payment')
      refuse({ amount: (whole(i.amount, 1) || p.received + i.amount > p.amount) && 'Enter an amount up to what is still due.', receivedOn: (!i.receivedOn || i.receivedOn > today) && 'Pick today or earlier.', evidence: short(i.evidence, 2) && 'Enter the receipt number.' })
      Object.assign(p, { received: p.received + i.amount, receivedOn: i.receivedOn, evidence: i.evidence.trim() })
      note(g, 'Payment recorded', i.evidence)
      return done('sales-group', g, `Recorded a payment for ${g.code}`)
    },
    attachGroupContract(i) {
      const g = groupOf(i.id)
      state(g.status === 'tentative', 'Hold the group before the contract is signed.')
      g.contract = i.file
      note(g, 'Contract signed', i.file.name)
      return done('sales-group', g, `Filed the signed contract of ${g.code}`)
    },
    confirmGroup(i) {
      const g = groupOf(i.id)
      state(g.status === 'tentative', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      state(g.contract !== null, 'The signed contract is missing.')
      const first = g.payments[0]
      state(first !== undefined && first.received >= first.amount, 'Finance has not recorded the first deposit in full.')
      g.status = 'definite'
      note(g, 'Definite')
      return done('sales-group', g, `${g.code} is definite`)
    },
    saveBeo(i) {
      const g = groupOf(i.id)
      state(g.status === 'definite', 'The BEO starts once the group is definite.')
      refuse({ menu: short(i.menu) && 'Write the menu.', setup: !i.setup && 'Pick the room setup.', schedule: (i.schedule.length === 0 || i.schedule.some((r) => !r.time || short(r.activity, 2) || (r.end !== '' && r.end <= r.time))) && 'Every line needs a start, an activity, and an end after the start.' })
      if (g.beo) g.oldBeos.push(g.beo)
      g.beo = { version: (g.beo?.version ?? 0) + 1, menu: i.menu.trim(), setup: i.setup, av: i.av.trim(), schedule: i.schedule.map((r) => ({ ...r })), signed: null, signedOn: null, by: me.name, at: now }
      note(g, 'BEO saved', `Version ${g.beo.version}`)
      return done('sales-group', g, `Saved BEO version ${g.beo.version} of ${g.code}`)
    },
    signBeo(i) {
      const g = groupOf(i.id)
      state(g.beo !== null && !g.beo.signed, 'There is no unsigned BEO.')
      refuse({ signedOn: (!i.signedOn || i.signedOn > today) && 'Pick today or earlier.' })
      Object.assign(g.beo!, { signed: i.file, signedOn: i.signedOn })
      note(g, 'BEO signed', i.file.name)
      return done('sales-group', g, `Client signed the BEO of ${g.code}`)
    },
    addRooming(i) {
      const g = groupOf(i.id)
      state(g.status === 'definite', 'Names go in once the group is definite.')
      refuse(roomingErrors(g, i, roomsHeld(g) - pickedUp(g)))
      const { id: _id, ...row } = i
      g.rooming.push({ ...row, guest: i.guest.trim(), id: `rm-${seq('rooming')}`, addedOn: today })
      g.pms = null
      return done('sales-group', g, `Added ${i.guest.trim()} to the rooming list of ${g.code}`)
    },
    removeRooming(i) {
      const g = groupOf(i.id)
      state(g.status === 'definite', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      g.rooming = g.rooming.filter((r) => r.id !== i.rowId)
      g.pms = null
      return done('sales-group', g, `Removed a name from the rooming list of ${g.code}`)
    },
    cutOff(i) {
      const g = groupOf(i.id)
      state(holdsRooms(g), `${g.code} holds no rooms.`)
      if (i.action === 'extend') {
        refuse({ cutoff: (!i.cutoff || i.cutoff <= g.cutoff || i.cutoff > g.start.slice(0, 10)) && 'Pick a later day, up to arrival.' })
        g.cutoff = i.cutoff
        note(g, 'Cut-off extended', i.cutoff)
      } else {
        const free = roomsHeld(g) - pickedUp(g)
        state(free > 0, 'Every room has a name.')
        g.released += free
        note(g, 'Rooms released', `${free} rooms a night`)
      }
      return done('sales-group', g, i.action === 'extend' ? `Extended the cut-off of ${g.code}` : `Released unnamed rooms of ${g.code}`)
    },
    recordAttrition(i) {
      const g = groupOf(i.id)
      state(g.status === 'definite' || g.status === 'actualized', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      refuse({ rooms: (whole(i.rooms, 1) || i.rooms > g.rooms) && `1 to ${g.rooms} rooms.`, charge: whole(i.charge) && 'Zero or more.', clause: short(i.clause) && 'Name the contract clause.' })
      g.attrition = { rooms: i.rooms, charge: i.charge, clause: i.clause.trim() }
      note(g, 'Attrition recorded', i.clause)
      return done('sales-group', g, `Recorded attrition on ${g.code}`)
    },
    actualizeGroup(i) {
      const g = groupOf(i.id)
      state(g.status === 'definite', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      state(g.start.slice(0, 10) <= today, 'The event has not started.')
      state(Boolean(g.beo?.signed), 'The client has not signed the BEO.')
      g.status = 'actualized'
      note(g, 'Actualized')
      return done('sales-group', g, `${g.code} took place`)
    },
    invoiceGroup(i) {
      const g = groupOf(i.id)
      state(g.status === 'actualized', 'Invoice the group after the event.')
      refuse({ number: short(i.number, 2) && 'Enter the invoice number.', amount: whole(i.amount, 1) && 'Enter the amount.' })
      g.invoice = { number: i.number.trim(), amount: i.amount }
      note(g, 'Final invoice', i.number)
      return done('sales-group', g, `Invoiced ${g.code}`)
    },
    closeGroup(i) {
      const g = groupOf(i.id)
      state(g.status === 'actualized', 'Close the group after the event.')
      state(g.invoice !== null, 'Finance has not issued the final invoice.')
      state(received(g) >= g.invoice!.amount, 'The final invoice is not paid in full.')
      refuse({ feedback: short(i.feedback) && 'Write what the client said.' })
      g.status = 'closed'
      g.feedback = i.feedback.trim()
      const month = g.start.slice(0, 7)
      const d = latestDisplacement(g)
      const nights = pickedUp(g) * g.nights
      if (nights > 0) s.production.push({ accountId: g.accountId, villaId: g.villaId, month, roomNights: nights, revenue: nights * (d?.groupRate ?? 0) })
      note(g, 'Closed', i.feedback)
      return done('sales-group', g, `Closed ${g.code} and added its production to the account`)
    },
    cancelGroup(i) {
      const g = groupOf(i.id)
      state(g.status !== 'closed' && g.status !== 'cancelled' && g.status !== 'actualized', `${g.code} is ${GROUP_STATUS.map[g.status].toLowerCase()}.`)
      refuse({ reason: short(i.reason) && 'Say why.' })
      g.status = 'cancelled'
      s.holds = s.holds.filter((h) => h.groupId !== g.id)
      note(g, 'Cancelled', i.reason)
      return done('sales-group', g, `Cancelled ${g.code}`)
    },

    createContract(i) {
      refuse(contractErrors(i))
      const a = sellable(i.accountId)
      villa(i.villaId)
      const deal = i.opportunityId ? dealOf(i.opportunityId) : null
      const c = newContract(i, deal?.ownerId ?? a.ownerId ?? me.id)
      if (deal) deal.contractId = c.id
      return done('sales-contract', c, `Drafted ${c.code} for ${a.name}`)
    },
    editContract(i) {
      const c = contractOf(i.id)
      state(c.status === 'draft', `${c.code} is ${contractStatusText(c.status)}. Make an addendum to change it.`)
      refuse(contractErrors(i))
      const { id: _id, ...rest } = i
      Object.assign(c, cleanContract(rest))
      note(c, 'Draft changed')
      return done('sales-contract', c, `Edited ${c.code}`)
    },
    submitContract(i) {
      const c = contractOf(i.id)
      state(c.status === 'draft', `${c.code} is ${contractStatusText(c.status)}.`)
      refuse({ justification: short(c.justification, 10) && 'Write the price justification in the draft first.' })
      Object.assign(c, { status: 'waiting_dos', submittedOn: today })
      note(c, 'Submitted')
      return done('sales-contract', c, `Submitted ${c.code}`)
    },
    approveContract(i) {
      const c = contractOf(i.id)
      const step = signer(c)
      c.approvals.push({ step, by: me.name, at: now, decision: 'approved', reason: '' })
      c.status = step === 'dos' ? 'waiting_gm' : 'sent'
      note(c, step === 'dos' ? 'Approved by the DOS' : 'Approved by the GM')
      return done('sales-contract', c, `Approved ${c.code}, ${contractStatusText(c.status)}`)
    },
    returnContract(i) {
      const c = contractOf(i.id)
      const step = signer(c)
      refuse({ reason: short(i.reason) && 'Say what to change.' })
      c.approvals.push({ step, by: me.name, at: now, decision: 'returned', reason: i.reason.trim() })
      c.status = 'draft'
      note(c, 'Sent back', i.reason)
      return done('sales-contract', c, `Sent back ${c.code}: ${i.reason.trim()}`)
    },
    activateContract(i) {
      const c = contractOf(i.id)
      state(c.status === 'sent', 'The DOS and the GM have to approve it first.')
      refuse({ signedOn: (!i.signedOn || i.signedOn > today) && 'Pick today or earlier.', rateCode: !/^[A-Z0-9-]{3,}$/.test(i.rateCode) && 'Capitals, digits and dashes, three or more.' })
      Object.assign(c, { status: 'active', signed: i.file, signedOn: i.signedOn, rateCode: i.rateCode })
      const old = s.contracts.find((x) => x.id === c.previousId)
      if (old && (old.status === 'active' || old.status === 'expired')) {
        old.status = 'renewed'
        note(old, 'Replaced', `By version ${c.version}`)
      }
      note(c, 'Active', `Rate code ${i.rateCode}`)
      return done('sales-contract', c, `${c.code} is active with rate code ${i.rateCode}`)
    },
    reviseContract(i) {
      const old = contractOf(i.id)
      state(old.status === 'active' || (old.status === 'expired' && i.kind === 'renewal'), `${old.code} is ${contractStatusText(old.status)}.`)
      state(!s.contracts.some((x) => x.previousId === old.id), 'A newer version exists already.')
      const { accountId, villaId, type, commitment, lines, releaseDays, blackout, blackouts, cancellation, payment } = old
      const dates = i.kind === 'renewal' ? { from: addDays(old.to, 1), to: addDays(old.to, daysBetween(old.from, old.to) + 1) } : { from: old.from, to: old.to }
      const c = newContract({ accountId, villaId, type, commitment, lines, releaseDays, blackout, blackouts: i.kind === 'renewal' ? [] : blackouts, cancellation, payment, ...dates, opportunityId: null, justification: '' }, old.ownerId, old)
      return done('sales-contract', c, `Drafted ${i.kind === 'renewal' ? 'the renewal' : 'an addendum'} of ${old.code}`)
    },

    createCampaign(i) {
      refuse(campaignErrors(i))
      i.villaIds.forEach(villa)
      const c: Campaign = { ...structuredClone(i), villaId: i.villaIds[0]!, id: `cmp-${s.next.campaign ?? 1}`, code: code('CMP', 'campaign'), name: i.name.trim(), budgetApprovedBy: null, rateApprovedBy: null, status: 'planned', results: [], leadIds: [], evaluation: null, history: [] }
      note(c, 'Planned')
      s.campaigns.push(c)
      return done('sales-campaign', c, `Planned campaign ${c.name}`)
    },
    approveCampaign(i) {
      const c = campaignOf(i.id)
      state(c.status === 'planned', `${c.code} is ${CAMPAIGN_STATUS.map[c.status].toLowerCase()}.`)
      const need: Position = i.part === 'budget' ? 'dosm' : 'revenue'
      if (me.position !== 'admin' && me.position !== need) throw new RuleError('APPROVAL_ROLE', `The ${POSITION.map[need]} approves the ${i.part}.`)
      if (i.part === 'budget') c.budgetApprovedBy = me.name
      else c.rateApprovedBy = me.name
      note(c, i.part === 'budget' ? 'Budget approved' : 'Rate approved')
      if (c.budgetApprovedBy && c.rateApprovedBy) {
        c.status = 'scheduled'
        note(c, 'Scheduled')
      }
      return done('sales-campaign', c, `Approved the ${i.part} of ${c.code}`)
    },
    startCampaign(i) {
      const c = campaignOf(i.id)
      state(c.status === 'scheduled', 'The budget and the rate need approval first.')
      state(c.from <= today, `It starts on ${c.from}.`)
      c.status = 'running'
      note(c, 'Running')
      return done('sales-campaign', c, `Started ${c.code}`)
    },
    endCampaign(i) {
      const c = campaignOf(i.id)
      state(c.status === 'running', `${c.code} is not running.`)
      c.status = 'ended'
      note(c, 'Ended')
      return done('sales-campaign', c, `Ended ${c.code}`)
    },
    recordResults(i) {
      const c = campaignOf(i.id)
      state(c.status === 'running' || c.status === 'ended', 'Results start once it runs.')
      const { id: _id, week, channel, ...n } = i
      refuse({ week: !week && 'Pick the week.', channel: !c.channels.includes(channel) && 'Pick one of its channels.', ...Object.fromEntries(Object.entries(n).map(([k, v]) => [k, whole(v) && 'Zero or more.'])) })
      const monday = weekOf(week)
      c.results = [...c.results.filter((r) => r.week !== monday || r.channel !== channel), { week: monday, channel, ...n }].sort((a, b) => a.week.localeCompare(b.week))
      note(c, 'Results recorded', `Week of ${monday}`)
      return done('sales-campaign', c, `Recorded results of ${c.code}`)
    },
    handOffLead(i) {
      const c = campaignOf(i.id)
      state(c.status === 'running' || c.status === 'ended', 'Leads arrive once it runs.')
      const { id: _id, ...lead } = i
      refuse(leadErrors(lead))
      villa(lead.villaId)
      const known = duplicatesOf(lead, s.accounts)[0]?.account
      const a = known ?? newLead(lead)
      if (!c.leadIds.includes(a.id)) c.leadIds.push(a.id)
      note(c, 'Lead handed to sales', a.name)
      return done('sales-campaign', c, known ? `Linked ${a.name}, already on file, to ${c.code}` : `Handed ${a.name} to sales`)
    },
    evaluateCampaign(i) {
      const c = campaignOf(i.id)
      state(c.status === 'ended', 'Evaluate it after it ends.')
      refuse({ note: short(i.note) && 'Write what you learned.' })
      c.status = 'evaluated'
      c.evaluation = { decision: i.decision, note: i.note.trim() }
      note(c, 'Evaluated', i.note)
      return done('sales-campaign', c, `Evaluated ${c.code}: ${i.decision}`)
    },

    addReview(i) {
      refuse(reviewErrors(i))
      villa(i.villaId)
      const r = { ...i, id: `rev-${s.next.review ?? 1}`, code: code('REV', 'review'), text: i.text.trim(), reply: null, escalation: null }
      s.reviews.push(r)
      return done('sales-review', r, `Recorded review ${r.code}`)
    },
    replyReview(i) {
      const r = reviewOf(i.id)
      state(!r.reply, 'It has a reply already.')
      refuse({ text: short(i.text, 10) && 'Write the reply you posted.' })
      r.reply = { text: i.text.trim(), at: now, by: me.name }
      return done('sales-review', r, `Replied to ${r.code}`)
    },
    escalateReview(i) {
      const r = reviewOf(i.id)
      state(!r.escalation, 'A department has it already.')
      refuse({ department: !i.department && 'Pick the department.', pic: short(i.pic, 2) && 'Name who fixes it.' })
      r.escalation = { department: i.department, pic: i.pic.trim(), at: now, action: '', resolvedAt: null }
      return done('sales-review', r, `Sent ${r.code} to ${i.department}`)
    },
    resolveReview(i) {
      const r = reviewOf(i.id)
      state(r.escalation !== null && !r.escalation.resolvedAt, 'Nothing is waiting on this review.')
      refuse({ action: short(i.action) && 'Write what was fixed.' })
      Object.assign(r.escalation!, { action: i.action.trim(), resolvedAt: now })
      return done('sales-review', r, `Fixed what ${r.code} reported`)
    },

    resolveAlert(i) {
      refuse({ note: short(i.note) && 'Write what you did.' })
      state(!s.alertActions.some((a) => a.key === i.key && a.kind === 'resolved'), 'Someone answered this alert already.')
      s.alertActions.push({ key: i.key, kind: 'resolved', toSeatId: null, note: i.note.trim(), by: me.name, at: now })
      return done('sales-alert', { id: i.key, code: i.key }, `Answered an alert: ${i.note.trim()}`)
    },
    addActionPlan(i) {
      refuse(planErrors(i))
      const p: ActionPlan = { ...i, id: `plan-${seq('plan')}`, done: null }
      s.actionPlans.push(p)
      return done('sales-action', { id: p.id, code: p.id }, `Added action: ${p.action}`)
    },
    completeActionPlan(i) {
      const p = findById(s.actionPlans, i.id, 'action')
      if (p.picId !== me.id && !['admin', 'dosm', 'sales_manager'].includes(me.position)) throw new RuleError('FORBIDDEN', 'Only the person assigned or their manager closes it.')
      state(!p.done, 'It is done already.')
      refuse({ note: short(i.note) && 'Write what you did.' })
      p.done = { note: i.note.trim(), on: today }
      return done('sales-action', { id: p.id, code: p.id }, `Finished action: ${p.action}`)
    },
    saveSchedule(i) {
      refuse(scheduleErrors(i))
      const id = `sch-${seq('schedule')}`
      s.schedules.push({ ...i, recipients: i.recipients.trim(), id, runs: [] })
      return done('sales-schedule', { id, code: id }, `Scheduled ${i.report}`)
    },
    toggleSchedule(i) {
      const x = findById(s.schedules, i.id, 'schedule')
      x.active = !x.active
      return done('sales-schedule', { id: x.id, code: x.id }, `${x.active ? 'Resumed' : 'Paused'} ${x.report}`)
    },
    saveTargets(i) {
      refuse({ targets: i.targets.some((t) => whole(t.amount)) && 'Zero or more.' })
      const key = (t: Target) => `${t.month}|${t.seatId}|${t.metric}|${t.villaId}|${t.segment}`
      const fresh = new Set(i.targets.map(key))
      s.targets = [...s.targets.filter((t) => !fresh.has(key(t))), ...i.targets.map((t) => ({ ...t }))]
      return done('sales-target', { id: 'targets', code: 'targets' }, `Saved ${i.targets.length} targets`)
    },
    savePermits(i) {
      refuse({ reason: short(i.reason) && 'Write the reason; the audit trail keeps it.' })
      state(i.position !== 'admin' && i.position !== me.position, 'Nobody changes their own permissions, and an administrator keeps every one.')
      const kept = Object.entries(i.cells).filter(([cell, on]) => {
        const [resource, permit] = cell.split('|') as [Resource, Permit]
        return on !== defaultPermit(i.position, resource, permit)
      })
      s.permits[i.position] = Object.fromEntries(kept)
      s.scopes[i.position] = i.scope
      return done('sales-permission', { id: i.position, code: i.position }, `Changed what a ${POSITION.map[i.position]} may do`)
    },
    logExport(i) {
      refuse({ reason: i.rows > EXPORT_FREE_ROWS && short(i.reason) && `Say why: the file holds more than ${EXPORT_FREE_ROWS} rows.` })
      return done('sales-export', { id: 'export', code: i.report }, `Exported ${i.rows} rows of ${i.report}`)
    },
    saveSettings(i) {
      refuse({ tierB: i.tierB >= i.tierA && 'Tier B starts below tier A.', probability: Object.values(i.probability).some((p) => !(p >= 0 && p <= 100)) && '0 to 100 percent.', dormantDays: whole(i.dormantDays, 1) && 'At least one day.', barFloorPct: !(i.barFloorPct >= 0 && i.barFloorPct <= 100) && '0 to 100 percent.' })
      s.settings = structuredClone(i)
      return done('sales-settings', { id: 'settings', code: 'settings' }, 'Changed the sales settings')
    },
    saveSeat(i) {
      const current = i.id ? findById(s.seats, i.id, 'seat') : null
      const owned = current ? s.accounts.filter((a) => a.ownerId === current.id && a.status !== 'closed') : []
      const leaving = current !== null && !i.active && owned.length > 0
      const heir = s.seats.find((x) => x.id === i.handOverTo && x.active && x.id !== i.id)
      let boss = s.seats.find((x) => x.id === i.managerId)
      while (boss && boss.id !== i.id) boss = s.seats.find((x) => x.id === boss!.managerId)
      refuse({ name: short(i.name, 2) && 'Enter the name.', userId: i.userId !== null && s.seats.some((x) => x.userId === i.userId && x.id !== i.id) && 'That login has a seat already.', managerId: i.id !== null && boss !== undefined && 'Someone cannot report to themselves.', handOverTo: leaving && !heir && `Pick who takes over ${owned.length} accounts.`, reason: leaving && short(i.reason) && 'Say why the accounts move.', email: badEmail(i.email) ? 'Enter a valid email address.' : s.seats.some((x) => x.id !== i.id && x.email.toLowerCase() === i.email.trim().toLowerCase()) && 'Someone in the team has that address.' })
      state(!(i.id === me.id && (i.locked || !i.active)), 'You cannot lock yourself out.')
      const { id: _id, handOverTo: _to, reason: _reason, ...fields } = i
      const clean = { ...fields, name: i.name.trim(), email: i.email.trim() }
      if (current) Object.assign(current, clean)
      const seat = current ?? { ...clean, id: `seat-${seq('seat')}`, lastSeenOn: null }
      if (!current) s.seats.push(seat)
      if (leaving) {
        for (const a of owned) {
          a.ownerId = heir!.id
          note(a, 'Owner changed', `${seat.name} to ${heir!.name}: ${i.reason.trim()}`)
        }
        for (const o of s.opportunities) if (o.ownerId === seat.id && isOpen(o)) o.ownerId = heir!.id
      }
      return done('sales-seat', { id: seat.id, code: seat.name }, `Saved ${seat.name}, ${POSITION.map[seat.position]}`)
    },
    saveSpace(i) {
      refuse({ name: short(i.name, 2) && 'Name the space.', capacity: whole(i.capacity, 1) && 'At least one person.' })
      villa(i.villaId)
      const current = i.id ? findById(s.spaces, i.id, 'space') : null
      const space = { villaId: i.villaId, name: i.name.trim(), capacity: i.capacity, active: i.active }
      const id = current?.id ?? `spc-${seq('space')}`
      if (current) Object.assign(current, space)
      else s.spaces.push({ id, ...space })
      return done('sales-space', { id, code: space.name }, `Saved ${space.name}`)
    },
  }
  return run[name](input)
}
