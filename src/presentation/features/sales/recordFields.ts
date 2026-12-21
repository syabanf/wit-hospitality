import type { SalesWorkspace } from '@/application/sales'
import type { ActivityInput, CampaignInput, GroupInput, OpportunityInput, ReviewInput, ScheduleInput } from '@/domain/sales/commands'
import { CHANNEL, DEAL_TYPE, EVENT_TYPE, masterLabels, MEETING_LABEL, PLATFORM, PLATFORM_MAX, PRIORITY, SENTIMENT, type ActionPlan, type Activity, type ActivityType, type Campaign, type CampaignChannel, type Contact, type DealType, type EventType, type FunctionSpace, type MasterItem, type MasterKind, type Opportunity, type Priority, type ReportSchedule, type Review, type ReviewPlatform, type SalesAccount, type SalesGroup, type SalesSegment, type Sentiment } from '@/domain/sales/model'
import { addDays } from '@/lib/dates'
import type { FormField, FormValues } from './formValues'
import { accountOptions, OBJECTIVE, options, SALES_REPORT, villaOptions } from './useSales'

/** The fields of every sales record, shared by its New form, the Edit button in lists and the one on its page. */

/** Active segments, with the one a record already has. */
export const segmentOptions = (w: SalesWorkspace, any?: string, keep?: string) => [
  ...(any ? [{ value: '', label: any }] : []),
  ...w.master.filter((m) => m.kind === 'segment' && (m.active || m.code === keep)).map((m) => ({ value: m.code, label: m.label })),
]
export const activityTypeOptions = (w: SalesWorkspace, any?: string, keep?: string) => [
  ...(any ? [{ value: '', label: any }] : []),
  ...w.master.filter((m) => m.kind === 'activity_type' && (m.active || m.code === keep)).map((m) => ({ value: m.code, label: m.label })),
]
export const masterOptions = (w: SalesWorkspace, kind: 'source' | 'lost_reason', keep?: string) => [...new Set([...masterLabels(w, kind), ...(keep ? [keep] : [])])].map((v) => ({ value: v, label: v }))
export const personOptions = (w: SalesWorkspace, any?: string) => [...(any ? [{ value: '', label: any }] : []), ...w.seats.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))]

export const accountFields = (w: SalesWorkspace, a: SalesAccount): FormField[] => [
  { name: 'name', label: 'Company name', value: a.name },
  { name: 'segment', label: 'Account type', type: 'select', options: segmentOptions(w, undefined, a.segment), value: a.segment },
  { name: 'city', label: 'City', value: a.city },
  { name: 'npwp', label: 'NPWP', value: a.npwp },
  { name: 'source', label: 'Lead source', type: 'select', options: masterOptions(w, 'source', a.source), value: a.source },
  { name: 'villaId', label: 'Main property', type: 'select', options: villaOptions(w), value: a.villaId },
]
export const readAccount = (v: FormValues) => ({ name: v.text('name'), segment: v.pick<SalesSegment>('segment'), city: v.text('city'), npwp: v.text('npwp'), source: v.text('source'), villaId: v.text('villaId') })

export const contactFields = (c?: Contact): FormField[] => [
  { name: 'name', label: 'Name', value: c?.name },
  { name: 'position', label: 'Position', value: c?.position },
  { name: 'email', label: 'Email', type: 'email', value: c?.email, hint: 'Email or phone, one of the two.' },
  { name: 'phone', label: 'Phone', type: 'tel', value: c?.phone },
  { name: 'birthday', label: 'Birthday', type: 'date', value: c?.birthday, hint: 'Optional. Only the sales team sees it.' },
]
export const readContact = (v: FormValues) => ({ name: v.text('name'), position: v.text('position'), email: v.text('email'), phone: v.text('phone'), birthday: v.text('birthday') || null })

export const activityFields = (w: SalesWorkspace, a?: Partial<Activity>): FormField[] => [
  { name: 'accountId', label: 'Account', type: 'select', options: accountOptions(w), value: a?.accountId },
  {
    name: 'contactId', label: 'Contact', type: 'select', value: a?.contactId, hint: 'Left empty, we take the main contact.',
    options: [{ value: '', label: 'Main contact' }, ...w.accounts.filter((x) => x.status !== 'closed' && (!a?.accountId || x.id === a.accountId)).flatMap((x) => x.contacts.map((c) => ({ value: c.id, label: `${c.name}, ${x.name}` })))],
  },
  { name: 'type', label: 'Type', type: 'select', options: activityTypeOptions(w, undefined, a?.type), value: a?.type },
  { name: 'at', label: 'When', type: 'datetime-local', value: a?.at ?? `${w.today}T10:00` },
  { name: 'priority', label: 'Priority', type: 'select', options: options(PRIORITY.map), value: a?.priority ?? 'normal' },
  { name: 'objective', label: 'Objective', value: a?.objective },
]
export function readActivity(w: SalesWorkspace, v: FormValues): ActivityInput {
  const contacts = w.accounts.find((a) => a.id === v.text('accountId'))?.contacts ?? []
  return { accountId: v.text('accountId'), contactId: (contacts.find((c) => c.id === v.text('contactId')) ?? contacts[0])?.id ?? null, type: v.pick<ActivityType>('type'), at: v.text('at'), objective: v.text('objective'), priority: v.pick<Priority>('priority') }
}

export const dealFields = (w: SalesWorkspace, o?: Partial<Opportunity>): FormField[] => [
  { name: 'name', label: 'Deal name', value: o?.name },
  { name: 'type', label: 'Type', type: 'select', options: options(DEAL_TYPE.map), value: o?.type },
  { name: 'villaId', label: 'Property', type: 'select', options: villaOptions(w), value: o?.villaId },
  { name: 'from', label: 'Arrival or first day', type: 'date', value: o?.from ?? addDays(w.today, 30) },
  { name: 'to', label: 'Departure or last day', type: 'date', value: o?.to ?? addDays(w.today, 32) },
  { name: 'rooms', label: 'Rooms a night', type: 'number', value: o?.rooms ?? 0 },
  { name: 'pax', label: 'People', type: 'number', value: o?.pax ?? 0 },
  { name: 'value', label: 'Value', type: 'number', value: o?.value },
  { name: 'expectedClose', label: 'Expected close', type: 'date', value: o?.expectedClose ?? addDays(w.today, 14) },
]
export const readDeal = (v: FormValues): Omit<OpportunityInput, 'accountId'> => ({ name: v.text('name'), type: v.pick<DealType>('type'), villaId: v.text('villaId'), from: v.text('from'), to: v.text('to'), rooms: v.num('rooms'), pax: v.num('pax'), value: v.num('value'), expectedClose: v.text('expectedClose') })

export const groupFields = (w: SalesWorkspace, g?: Partial<SalesGroup>): FormField[] => [
  { name: 'name', label: 'Event name', value: g?.name },
  { name: 'type', label: 'Type', type: 'select', options: options(EVENT_TYPE.map), value: g?.type },
  { name: 'villaId', label: 'Property', type: 'select', options: villaOptions(w), value: g?.villaId },
  { name: 'start', label: 'Start', type: 'datetime-local', value: g?.start ?? `${addDays(w.today, 30)}T09:00` },
  { name: 'end', label: 'End', type: 'datetime-local', value: g?.end ?? `${addDays(w.today, 32)}T17:00` },
  { name: 'pax', label: 'People', type: 'number', value: g?.pax || '' },
  { name: 'rooms', label: 'Rooms a night', type: 'number', value: g?.rooms ?? 0, hint: 'A group stay starts at 10; a meeting or wedding may take none.' },
  { name: 'budget', label: 'Client budget', type: 'number', value: g?.budget ?? 0 },
  { name: 'fbNeeds', label: 'Food and drinks', value: g?.fbNeeds },
]
export const readGroup = (v: FormValues): Omit<GroupInput, 'accountId' | 'opportunityId'> => ({ name: v.text('name'), villaId: v.text('villaId'), type: v.pick<EventType>('type'), start: v.text('start'), end: v.text('end'), pax: v.num('pax'), rooms: v.num('rooms'), fbNeeds: v.text('fbNeeds'), budget: v.num('budget') || 0 })

export const campaignFields = (w: SalesWorkspace, c?: Campaign): FormField[] => [
  { name: 'name', label: 'Campaign name', value: c?.name, wide: true },
  { name: 'villaIds', label: 'Properties', type: 'checks', options: villaOptions(w), values: c?.villaIds, hint: 'The first one leads the campaign and gets its leads.' },
  { name: 'channels', label: 'Channels', type: 'checks', options: options(CHANNEL.map), values: c?.channels },
  { name: 'objective', label: 'Objective', type: 'select', options: options(OBJECTIVE), value: c?.objective },
  { name: 'segment', label: 'Segment', type: 'select', options: segmentOptions(w, undefined, c?.segment), value: c?.segment },
  { name: 'budget', label: 'Budget', type: 'number', value: c?.budget },
  { name: 'targetRevenue', label: 'Target revenue', type: 'number', value: c?.targetRevenue, hint: 'For a booking campaign.' },
  { name: 'from', label: 'Start', type: 'date', value: c?.from ?? addDays(w.today, 14), hint: 'At least 14 days ahead.' },
  { name: 'to', label: 'End', type: 'date', value: c?.to ?? addDays(w.today, 44) },
  { name: 'promoCode', label: 'Promo code', value: c?.promoCode, hint: 'Revenue opens it before the campaign runs.' },
]
export const readCampaign = (v: FormValues): CampaignInput => ({ name: v.text('name'), villaIds: v.all('villaIds'), channels: v.all<CampaignChannel>('channels'), objective: v.pick<Campaign['objective']>('objective'), segment: v.pick<SalesSegment>('segment'), budget: v.num('budget'), from: v.text('from'), to: v.text('to'), targetRevenue: v.num('targetRevenue') || 0, promoCode: v.text('promoCode').trim().toUpperCase() })

export const reviewFields = (w: SalesWorkspace, r?: Review): FormField[] => [
  { name: 'platform', label: 'Platform', type: 'select', options: PLATFORM.keys.map((p) => ({ value: p, label: `${PLATFORM.map[p]}, out of ${PLATFORM_MAX[p]}` })), value: r?.platform },
  { name: 'score', label: 'Score', type: 'number', value: r?.score },
  { name: 'villaId', label: 'Property', type: 'select', options: villaOptions(w), value: r?.villaId },
  { name: 'at', label: 'Received', type: 'datetime-local', value: r?.at.slice(0, 16) ?? `${w.today}T08:00` },
  { name: 'sentiment', label: 'Sentiment', type: 'select', options: options(SENTIMENT.map), value: r?.sentiment ?? 'positive' },
  { name: 'topics', label: 'Topics', value: r?.topics.join(', '), hint: 'Breakfast, noise, air conditioning. Separate them with commas.' },
  { name: 'accountId', label: 'Company of the guest', type: 'select', options: accountOptions(w, 'None'), value: r?.accountId },
  { name: 'text', label: 'Review', type: 'textarea', value: r?.text },
]
export const readTopics = (v: FormValues) => [...new Set(v.text('topics').split(',').map((t) => t.trim()).filter(Boolean))]
export const readReview = (v: FormValues): ReviewInput => ({ platform: v.pick<ReviewPlatform>('platform'), score: v.num('score'), villaId: v.text('villaId'), at: v.text('at'), sentiment: v.pick<Sentiment>('sentiment'), topics: readTopics(v), accountId: v.text('accountId') || null, text: v.text('text') })

export const planFields = (w: SalesWorkspace, p?: ActionPlan): FormField[] => [
  { name: 'meeting', label: 'Meeting', type: 'select', options: options(MEETING_LABEL), value: p?.meeting },
  { name: 'date', label: 'Meeting date', type: 'date', value: p?.date ?? w.today },
  { name: 'notes', label: 'Meeting notes', type: 'textarea', value: p?.notes },
  { name: 'action', label: 'Action', wide: true, value: p?.action },
  { name: 'picId', label: 'Who does it', type: 'select', options: personOptions(w, 'Pick a person'), value: p?.picId },
  { name: 'due', label: 'Due', type: 'date', value: p?.due ?? addDays(w.today, 7) },
  { name: 'priority', label: 'Priority', type: 'select', options: options(PRIORITY.map), value: p?.priority ?? 'normal' },
  { name: 'villaId', label: 'Property', type: 'select', options: villaOptions(w, 'Whole company'), value: p?.villaId },
  { name: 'reference', label: 'Reference', value: p?.reference, hint: 'The record it is about, for example CTR-001.' },
]
export const readPlan = (v: FormValues): Omit<ActionPlan, 'id' | 'done'> => ({ meeting: v.pick<ActionPlan['meeting']>('meeting'), date: v.text('date'), notes: v.text('notes'), action: v.text('action'), picId: v.text('picId'), due: v.text('due'), priority: v.pick<Priority>('priority'), villaId: v.text('villaId') || null, reference: v.text('reference').trim().toUpperCase() })

export const FREQUENCY = { daily: 'Every day', weekly: 'Every Monday', monthly: 'First of the month' } as const
export const FORMAT = { pdf: 'PDF', csv: 'Excel (CSV)' } as const
export const scheduleFields = (w: SalesWorkspace, x?: ReportSchedule, report?: string): FormField[] => [
  { name: 'report', label: 'Report', type: 'select', options: Object.values(SALES_REPORT).map((r) => ({ value: r, label: r })), value: x?.report ?? report },
  { name: 'villaId', label: 'Property', type: 'select', options: villaOptions(w, 'All properties'), value: x?.villaId },
  { name: 'frequency', label: 'How often', type: 'select', options: options(FREQUENCY), value: x?.frequency },
  { name: 'time', label: 'Send time', type: 'time', value: x?.time ?? '08:00' },
  { name: 'format', label: 'Format', type: 'select', options: options(FORMAT), value: x?.format },
  { name: 'recipients', label: 'Email addresses', value: x?.recipients, hint: 'Separate them with commas.' },
  { name: 'active', label: 'Switched on', type: 'switch', value: x?.active ?? true },
]
export const readSchedule = (v: FormValues): ScheduleInput => ({ report: v.text('report'), villaId: v.text('villaId') || null, frequency: v.pick<ReportSchedule['frequency']>('frequency'), time: v.text('time'), format: v.pick<ReportSchedule['format']>('format'), recipients: v.text('recipients'), active: v.on('active') })

export const spaceFields = (w: SalesWorkspace, x?: FunctionSpace): FormField[] => [
  { name: 'name', label: 'Name', value: x?.name },
  { name: 'villaId', label: 'Property', type: 'select', options: villaOptions(w), value: x?.villaId },
  { name: 'capacity', label: 'Capacity, people', type: 'number', value: x?.capacity },
  { name: 'active', label: 'Active', type: 'switch', value: x?.active ?? true },
]
export const readSpace = (v: FormValues, id: string | null) => ({ id, name: v.text('name'), villaId: v.text('villaId'), capacity: v.num('capacity'), active: v.on('active') })

/** What the free value of each master list holds. */
export const MASTER_VALUE: Record<MasterKind, string> = { season: 'Dates', comp_set: 'Property it competes with', segment: 'Note', source: 'Note', activity_type: 'Note', lost_reason: 'Note' }
export const masterFields = (w: SalesWorkspace, kind: MasterKind, m?: MasterItem): FormField[] => [
  { name: 'code', label: 'Code', value: m?.code },
  { name: 'label', label: 'Label', value: m?.label },
  { name: 'value', label: MASTER_VALUE[kind], value: m?.value },
  { name: 'effective', label: 'Effective date', type: 'date', value: m?.effective ?? w.today },
  { name: 'active', label: 'Active', type: 'switch', value: m?.active ?? true },
]
export const readMaster = (v: FormValues, kind: MasterKind, id: string | null) => ({ id, kind, code: v.text('code'), label: v.text('label'), value: v.text('value'), effective: v.text('effective'), active: v.on('active') })
