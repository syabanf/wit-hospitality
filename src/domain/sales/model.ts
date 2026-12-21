import type { Attachment } from '../attachment'
import type { IsoDate } from '@/lib/dates'
import type { Quote, QuoteDocument, QuoteTemplate } from './quotation'

/**
 * Sales and marketing: companies and their contacts, sales activities, the pipeline, groups and
 * events, contract rates, campaigns and reviews. The flow follows "Business Flow: Sales CRM"
 * (17 Dec 2026), processes P1 to P8; screens follow the functional specification, S02 to S36.
 */

export const labels = <K extends string>(map: Record<K, string>) => ({ map, keys: Object.keys(map) as K[] })

/** What someone does in sales, on top of their console role. */
export const POSITION = labels({
  sales_executive: 'Sales Executive',
  sales_manager: 'Sales Manager',
  dosm: 'Director of Sales & Marketing',
  gm: 'General Manager',
  revenue: 'Revenue Manager',
  reservation: 'Reservation',
  banquet: 'Banquet and operations',
  marketing: 'Marketing',
  finance: 'Finance',
  admin: 'Sales admin',
  owner: 'Owner, read only',
})
export type Position = keyof typeof POSITION.map

export interface Seat {
  id: string
  /** The console login behind the seat; null for a person without one. */
  userId: string | null
  name: string
  position: Position
  /** The seat this one reports to: team scope and alert escalation follow it. */
  managerId: string | null
  active: boolean
  email: string
  /** Properties this person works for; empty means every property their login opens. */
  villaIds: string[]
  /** Kept out of sales until an administrator unlocks them. */
  locked: boolean
  /** The last day they opened the sales pages. */
  lastSeenOn: IsoDate | null
}

export const SEGMENT = labels({ corporate: 'Corporate', travel_agent: 'Travel agent', government: 'Government', mice: 'MICE', group: 'Group', wedding: 'Wedding', villa_owner: 'Villa owner' })
export type SalesSegment = keyof typeof SEGMENT.map

export const ACCOUNT_STATUS = labels({ new: 'New', active: 'Active', dormant: 'Dormant', closed: 'Closed' })
export type AccountStatus = keyof typeof ACCOUNT_STATUS.map

export type Tier = 'A' | 'B' | 'C'
export const TIERS: readonly Tier[] = ['A', 'B', 'C']

export interface Contact {
  id: string
  name: string
  position: string
  email: string
  phone: string
  birthday: IsoDate | null
}

/** One line of a record's history. */
export interface Entry {
  at: string
  by: string
  label: string
  note: string
}

export interface CreditRequest {
  days: number
  reason: string
  status: 'pending' | 'approved' | 'rejected'
  approvedDays: number | null
  decidedBy: string | null
}

export interface SalesAccount {
  id: string
  /** ACC-001. */
  code: string
  name: string
  segment: SalesSegment
  city: string
  npwp: string
  source: string
  /** The property that looks after the account; production may land at any property. */
  villaId: string
  /** The one seat that owns the account; null until a manager assigns it. */
  ownerId: string | null
  tier: Tier | null
  status: AccountStatus
  contacts: Contact[]
  enquiry: string
  potentialNights: number
  miceNeeds: string
  routineMice: boolean
  credit: CreditRequest | null
  createdOn: IsoDate
  activatedOn: IsoDate | null
  /** How and by when a dormant account is won back. */
  reactivation: { method: string; due: IsoDate } | null
  /** Set on the record a merge closed. */
  mergedInto: string | null
  /** The city ledger account that finance bills, when there is one. */
  ledgerAccountId: string | null
  history: Entry[]
}

/** Room nights and room revenue an account brought to a property in a month. */
export interface Production {
  accountId: string
  villaId: string
  /** YYYY-MM. */
  month: string
  roomNights: number
  revenue: number
}

export const ACTIVITY_TYPE = labels({ call: 'Call', visit: 'Visit', site_inspection: 'Site inspection', entertainment: 'Entertainment' })
export type ActivityType = keyof typeof ACTIVITY_TYPE.map
export const OUTCOME = labels({ positive: 'Positive', opportunity: 'Opportunity', waiting: 'Waiting', no_answer: 'No answer', booking_won: 'Booking won' })
export type Outcome = keyof typeof OUTCOME.map

export const PRIORITY = labels({ high: 'High', normal: 'Normal', low: 'Low' })
export type Priority = keyof typeof PRIORITY.map

export interface Activity {
  id: string
  code: string
  type: ActivityType
  accountId: string
  contactId: string | null
  ownerId: string
  /** YYYY-MM-DDTHH:MM. */
  at: string
  objective: string
  checkIn: { at: string; lat: number; lng: number } | null
  photo: Attachment | null
  outcome: Outcome | null
  result: string
  doneAt: string | null
  followUp: { action: string; due: IsoDate; time: string; doneAt: string | null; note: string } | null
  priority: Priority
  expense: { amount: number; receipt: Attachment | null; status: 'submitted' | 'approved' | 'rejected' } | null
  opportunityId: string | null
  createdAt: string
  history: Entry[]
}

export interface WeekPlan {
  ownerId: string
  /** The Monday the plan covers. */
  week: IsoDate
  status: 'submitted' | 'approved' | 'returned'
  note: string
}

export const STAGE = labels({ prospect: 'Prospect', proposal: 'Proposal sent', negotiation: 'Negotiation', tentative: 'Tentative', won: 'Won', lost: 'Lost' })
export type Stage = keyof typeof STAGE.map
export const OPEN_STAGES: readonly Stage[] = ['prospect', 'proposal', 'negotiation', 'tentative']
export const DEAL_TYPE = labels({ group: 'Group', mice: 'MICE', wedding: 'Wedding', corporate_rate: 'Corporate rate', ta_rate: 'Travel agent rate', government: 'Government' })
export type DealType = keyof typeof DEAL_TYPE.map
/** Deals that need displacement and a group record before an offer goes out. */
export const isGroupDeal = (t: DealType) => t === 'group' || t === 'mice' || t === 'wedding'
/** Deals that end in a contract rate and take no deposit. */
export const isRateDeal = (t: DealType) => t === 'corporate_rate' || t === 'ta_rate' || t === 'government'

export const AVAILABILITY = labels({ available: 'Available', partial: 'Partly available', full: 'Not available' })
export type Availability = keyof typeof AVAILABILITY.map

export interface Opportunity {
  id: string
  code: string
  name: string
  accountId: string
  type: DealType
  villaId: string
  ownerId: string
  from: IsoDate
  to: IsoDate
  rooms: number
  pax: number
  value: number
  expectedClose: IsoDate
  stage: Stage
  stageSince: IsoDate
  availability: { status: Availability; free: number; alternatives: string; note: string; at: string } | null
  /** The quotation being written; null while the offer lives in a file of its own. */
  quote: Quote | null
  proposals: { version: number; at: string; by: string; value: number; file: Attachment | null; document: QuoteDocument | null }[]
  terms: { rate: number; inclusions: string; payment: string } | null
  discount: { pct: number; reason: string; status: 'pending' | 'approved' | 'rejected'; decidedBy: string | null } | null
  optionDate: IsoDate | null
  confirmation: string
  confirmationFile: Attachment | null
  depositRef: string
  lost: { reason: string; note: string } | null
  closedOn: IsoDate | null
  groupId: string | null
  contractId: string | null
  history: Entry[]
}

export const GROUP_STATUS = labels({ enquiry: 'Enquiry', prospect: 'Prospect', tentative: 'Tentative', definite: 'Definite', actualized: 'Actualized', closed: 'Closed', cancelled: 'Cancelled' })
export type SalesGroupStatus = keyof typeof GROUP_STATUS.map
export const EVENT_TYPE = labels({ group: 'Group stay', event: 'Event', meeting: 'Meeting', wedding: 'Wedding', gala: 'Gala dinner' })
export type EventType = keyof typeof EVENT_TYPE.map
export const DECISION = labels({ accept: 'Accept', review: 'Review rate', decline: 'Decline' })
export type Decision = keyof typeof DECISION.map

export interface DisplacementInput {
  groupRooms: number
  groupNights: number
  groupRate: number
  groupFb: number
  transientRooms: number
  transientNights: number
  bar: number
  /** Food and drinks a transient guest adds, as a percent of the room rate. */
  transientFbPct: number
}
export interface Displacement extends DisplacementInput {
  version: number
  by: string
  at: string
  decision: Decision | null
  reason: string
  decidedBy: string | null
}

export interface RoomingRow {
  id: string
  guest: string
  roomType: string
  from: IsoDate
  to: IsoDate
  rooms: number
  addedOn: IsoDate
}
/** What someone fills in for a guest on the rooming list. */
export type RoomingInput = Omit<RoomingRow, 'id' | 'addedOn'>

/** The last exchange with the property system. The console simulates it: no real system answers. */
export interface SyncMark {
  status: 'synced' | 'failed'
  reference: string
  at: string
}

export interface BeoLine {
  time: string
  end: string
  activity: string
  pic: string
}
export interface Beo {
  version: number
  menu: string
  setup: string
  av: string
  schedule: BeoLine[]
  signed: Attachment | null
  signedOn: IsoDate | null
  by: string
  at: string
}

export interface GroupPaymentRow {
  id: string
  due: IsoDate
  amount: number
  received: number
  receivedOn: IsoDate | null
  evidence: string
}

export interface SalesGroup {
  id: string
  code: string
  name: string
  accountId: string
  opportunityId: string | null
  villaId: string
  ownerId: string
  type: EventType
  start: string
  end: string
  pax: number
  /** Rooms a night. */
  rooms: number
  nights: number
  fbNeeds: string
  budget: number
  status: SalesGroupStatus
  displacements: Displacement[]
  optionDate: IsoDate | null
  contract: Attachment | null
  beo: Beo | null
  /** Function sheets a newer version replaced. */
  oldBeos: Beo[]
  /** The rooming list in the property system. */
  pms: SyncMark | null
  rooming: RoomingRow[]
  cutoff: IsoDate
  /** Rooms given back at cut-off. */
  released: number
  attrition: { rooms: number; charge: number; clause: string } | null
  payments: GroupPaymentRow[]
  invoice: { number: string; amount: number } | null
  feedback: string
  history: Entry[]
}

export interface FunctionSpace {
  id: string
  villaId: string
  name: string
  capacity: number
  active: boolean
}
export interface SpaceHold {
  id: string
  spaceId: string
  groupId: string
  start: string
  end: string
  pax: number
}

export const CONTRACT_STATUS = labels({ draft: 'Draft', waiting_dos: 'Waiting DOS', waiting_gm: 'Waiting GM', sent: 'Sent to client', active: 'Active', expired: 'Expired', renewed: 'Renewed' })
export type ContractStatus = keyof typeof CONTRACT_STATUS.map
/** The status inside a sentence: "waiting DOS" keeps its capitals. */
export const contractStatusText = (s: ContractStatus) => CONTRACT_STATUS.map[s].replace(/^./, (c) => c.toLowerCase())
export const CONTRACT_TYPE = labels({ corporate: 'Corporate rate', ta_net: 'Travel agent net rate', government: 'Government rate', allotment: 'Allotment' })
export type SalesContractType = keyof typeof CONTRACT_TYPE.map
export const RATE_SEASON = labels({ low: 'Low', high: 'High', peak: 'Peak' })
export type RateSeason = keyof typeof RATE_SEASON.map

export interface RateLine {
  roomType: string
  season: RateSeason
  rate: number
  allotment: number
}

export interface SalesContract {
  id: string
  code: string
  version: number
  /** The version this one replaces, for an addendum or a renewal. */
  previousId: string | null
  accountId: string
  opportunityId: string | null
  villaId: string
  ownerId: string
  type: SalesContractType
  from: IsoDate
  to: IsoDate
  commitment: number
  lines: RateLine[]
  releaseDays: number
  blackout: string
  /** Nights the contract rate does not sell. */
  blackouts: { from: IsoDate; to: IsoDate }[]
  /** The rate code in the property system. */
  pms: SyncMark | null
  cancellation: string
  payment: string
  justification: string
  status: ContractStatus
  signed: Attachment | null
  signedOn: IsoDate | null
  rateCode: string
  approvals: { step: 'dos' | 'gm'; by: string; at: string; decision: 'approved' | 'returned'; reason: string }[]
  submittedOn: IsoDate | null
  history: Entry[]
}

export const CAMPAIGN_STATUS = labels({ planned: 'Planned', scheduled: 'Scheduled', running: 'Running', ended: 'Ended', evaluated: 'Evaluated' })
export type CampaignStatus = keyof typeof CAMPAIGN_STATUS.map
export const CHANNEL = labels({ google: 'Google Ads', meta: 'Meta', metasearch: 'Metasearch', email: 'Email', linkedin: 'LinkedIn' })
export type CampaignChannel = keyof typeof CHANNEL.map

export interface CampaignResult {
  week: IsoDate
  channel: CampaignChannel
  spend: number
  clicks: number
  sessions: number
  starts: number
  bookings: number
  revenue: number
}

export interface Campaign {
  id: string
  code: string
  name: string
  /** The property that leads the campaign; `villaIds` holds every property in it. */
  villaId: string
  villaIds: string[]
  objective: 'booking' | 'lead'
  segment: SalesSegment
  channels: CampaignChannel[]
  budget: number
  from: IsoDate
  to: IsoDate
  targetRevenue: number
  promoCode: string
  budgetApprovedBy: string | null
  rateApprovedBy: string | null
  status: CampaignStatus
  /** Results marketing keys in each week, per channel. */
  results: CampaignResult[]
  leadIds: string[]
  evaluation: { decision: 'continue' | 'change' | 'stop'; note: string } | null
  history: Entry[]
}

export const PLATFORM = labels({ google: 'Google', tripadvisor: 'TripAdvisor', booking: 'Booking.com', agoda: 'Agoda', traveloka: 'Traveloka' })
export type ReviewPlatform = keyof typeof PLATFORM.map
export const PLATFORM_MAX: Record<ReviewPlatform, 5 | 10> = { google: 5, tripadvisor: 5, booking: 10, agoda: 10, traveloka: 10 }
export const DEPARTMENTS = ['Front office', 'Housekeeping', 'Engineering', 'Food and drinks'] as const
export const REVIEW_STATUS = labels({ new: 'New', replied: 'Replied', escalated: 'Escalated', resolved: 'Resolved' })
export type ReviewStatus = keyof typeof REVIEW_STATUS.map

export const SENTIMENT = labels({ positive: 'Positive', neutral: 'Neutral', negative: 'Negative' })
export type Sentiment = keyof typeof SENTIMENT.map

export interface Review {
  id: string
  code: string
  platform: ReviewPlatform
  villaId: string
  score: number
  text: string
  sentiment: Sentiment
  topics: string[]
  at: string
  accountId: string | null
  reply: { text: string; at: string; by: string } | null
  escalation: { department: string; pic: string; at: string; action: string; resolvedAt: string | null } | null
}

export interface ActionPlan {
  id: string
  meeting: 'daily' | 'weekly_sales' | 'weekly_revenue' | 'monthly' | 'annual'
  date: IsoDate
  notes: string
  action: string
  picId: string
  priority: Priority
  /** Null for the whole company. */
  villaId: string | null
  /** The record the action is about, for example CTR-001. */
  reference: string
  due: IsoDate
  done: { note: string; on: IsoDate } | null
}
export const MEETING_LABEL: Record<ActionPlan['meeting'], string> = { daily: 'Daily briefing', weekly_sales: 'Weekly sales', weekly_revenue: 'Weekly revenue', monthly: 'Monthly review', annual: 'Annual budget' }

export interface ReportSchedule {
  id: string
  report: string
  frequency: 'daily' | 'weekly' | 'monthly'
  time: string
  recipients: string
  /** Null for every property. */
  villaId: string | null
  format: 'pdf' | 'csv'
  active: boolean
  /** Deliveries, newest first. The console records them; no email leaves it. */
  runs: { at: string; by: string; rows: number; status: 'delivered' | 'failed'; note: string }[]
}

export const METRIC = labels({ room_nights: 'Room nights', revenue: 'Revenue', calls: 'Calls', new_accounts: 'New accounts' })
export type TargetMetric = keyof typeof METRIC.map
export interface Target {
  /** YYYY-MM. */
  month: string
  /** Empty for the property's own budget. */
  seatId: string
  metric: TargetMetric
  amount: number
  /** Empty when the target covers every property. */
  villaId: string
  /** Empty when the target covers every segment. */
  segment: SalesSegment | ''
}

/** What a person did about an alert. The alert itself comes from the records. */
export interface AlertAction {
  key: string
  kind: 'acknowledged' | 'reassigned' | 'escalated' | 'resolved'
  /** Who it went to, when it was reassigned or escalated. */
  toSeatId: string | null
  note: string
  by: string
  at: string
}

export interface SalesSettings {
  tierA: number
  tierB: number
  probability: Record<Stage, number>
  dormantDays: number
  reactivationDays: number
  weeklyCalls: number
  stalledDays: number
  /** The lowest group rate, as a percent of BAR, that needs no exception. */
  barFloorPct: number
  /** The most a sales manager may give without the DOSM. */
  discountLimitPct: number
  depositPct: number
  cutoffDays: number
  beoDays: number
}

/** Lists the sales admin keeps. Segments and activity types are fixed by the flow, so they only switch off. */
export const MASTER = labels({ segment: 'Segments', source: 'Lead sources', activity_type: 'Activity types', lost_reason: 'Lost reasons', season: 'Seasons', comp_set: 'Comp set' })
export type MasterKind = keyof typeof MASTER.map
export const FIXED_MASTER: readonly MasterKind[] = ['segment', 'activity_type']

export interface MasterItem {
  id: string
  kind: MasterKind
  code: string
  label: string
  /** A season's dates or a competitor's property. */
  value: string
  effective: IsoDate
  active: boolean
  updatedBy: string
  updatedAt: string
}

/** A property's competitors in one month, as an STR report gives them. */
export interface MarketMonth {
  villaId: string
  month: string
  occupancy: number
  adr: number
}

export const CONNECTOR = labels({
  pms_read: 'Property system, read',
  pms_write: 'Property system, write',
  banquet: 'Banquet and catering',
  booking_engine: 'Booking engine and web analytics',
  ads: 'Ads platforms',
  str: 'STR market report',
  reviews: 'Review platforms',
  finance: 'Finance',
})
export type Connector = keyof typeof CONNECTOR.map
export const CONNECTOR_INFO: Record<Connector, { direction: 'read' | 'write' | 'both'; brings: string; every: string }> = {
  pms_read: { direction: 'read', brings: 'Occupancy, ADR, segments and account production', every: 'Daily, 06:00' },
  pms_write: { direction: 'write', brings: 'Contract rate codes, group blocks and rooming lists', every: 'On approval' },
  banquet: { direction: 'both', brings: 'Function spaces, holds and signed BEOs', every: 'Hourly' },
  booking_engine: { direction: 'read', brings: 'Sessions, booking starts, bookings and promo codes', every: 'Daily, 06:30' },
  ads: { direction: 'read', brings: 'Spend and clicks from Google, Meta and metasearch', every: 'Daily, 07:00' },
  str: { direction: 'read', brings: 'Comp set occupancy and ADR for MPI, ARI and RGI', every: 'Monthly, day 5' },
  reviews: { direction: 'read', brings: 'Reviews and scores from five platforms', every: 'Hourly' },
  finance: { direction: 'both', brings: 'Deposits, invoices and credit terms', every: 'Daily, 18:00' },
}

export interface IntegrationRun {
  id: string
  connector: Connector
  villaId: string
  startedAt: string
  endedAt: string
  status: 'success' | 'partial' | 'failed'
  read: number
  written: number
  errors: { record: string; message: string }[]
  by: string
  /** The days it read. */
  from: IsoDate
  to: IsoDate
  /** The run this one repeats. */
  retryOf: string | null
}

/** Ties a profile in an outside system to a sales account. */
export interface IntegrationMapping {
  id: string
  connector: Connector
  villaId: string
  externalId: string
  accountId: string | null
  from: IsoDate
  to: IsoDate
}

/** Two accounts someone flagged as one company; a manager merges or keeps them. */
export interface MergeRequest {
  id: string
  accountId: string
  otherId: string
  reason: string
  by: string
  at: string
}

/** One line of the sales audit trail. Nothing edits or removes it. */
export interface SalesLogEntry {
  id: string
  at: string
  by: string
  position: Position
  action: 'create' | 'update' | 'delete' | 'approve' | 'reject' | 'status' | 'export'
  /** The record's kind and number. */
  entity: string
  code: string
  villaId: string | null
  outcome: 'success' | 'refused'
  reason: string
  summary: string
  changes: { field: string; before: string; after: string }[]
}

export interface SalesState {
  seats: Seat[]
  settings: SalesSettings
  accounts: SalesAccount[]
  production: Production[]
  activities: Activity[]
  weekPlans: WeekPlan[]
  opportunities: Opportunity[]
  groups: SalesGroup[]
  spaces: FunctionSpace[]
  holds: SpaceHold[]
  contracts: SalesContract[]
  campaigns: Campaign[]
  reviews: Review[]
  actionPlans: ActionPlan[]
  schedules: ReportSchedule[]
  targets: Target[]
  alertActions: AlertAction[]
  master: MasterItem[]
  market: MarketMonth[]
  runs: IntegrationRun[]
  mappings: IntegrationMapping[]
  mergeRequests: MergeRequest[]
  templates: QuoteTemplate[]
  /** Cells of the permission matrix that differ from the flow, by position and `resource|permit`. */
  permits: Partial<Record<Position, Record<string, boolean>>>
  scopes: Partial<Record<Position, 'own' | 'team' | 'all'>>
  log: SalesLogEntry[]
  /** The last day the daily check ran. */
  checkedOn: IsoDate | null
  next: Record<string, number>
}

/** The active labels of one list. */
export const masterLabels = (s: Pick<SalesState, 'master'>, kind: MasterKind) => s.master.filter((m) => m.kind === kind && m.active).map((m) => m.label)

export const DEFAULT_SALES_SETTINGS: SalesSettings = {
  tierA: 800,
  tierB: 300,
  probability: { prospect: 10, proposal: 40, negotiation: 60, tentative: 80, won: 100, lost: 0 },
  dormantDays: 180,
  reactivationDays: 30,
  weeklyCalls: 60,
  stalledDays: 14,
  barFloorPct: 75,
  discountLimitPct: 10,
  depositPct: 50,
  cutoffDays: 14,
  beoDays: 7,
}
