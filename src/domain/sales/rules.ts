import { scopeOf } from './permissions'
import { addDays, daysBetween, startOfWeek, type IsoDate } from '@/lib/dates'
import { overlaps } from '../booking'
import {
  CONTRACT_STATUS,
  isGroupDeal,
  OPEN_STAGES,
  PLATFORM_MAX,
  type Activity,
  type AlertAction,
  type Displacement,
  type DisplacementInput,
  type Opportunity,
  type Position,
  type Production,
  type Review,
  type ReviewPlatform,
  type SalesAccount,
  type SalesContract,
  type SalesGroup,
  type SalesSettings,
  type SalesState,
  type MasterItem,
  type Seat,
  type Stage,
  type Tier,
} from './model'

const norm = (v: string) => v.toLowerCase().replace(/\b(pt|cv|tbk)\b\.?/g, '').replace(/[^a-z0-9]/g, '')
const digits = (v: string) => v.replace(/\D/g, '').replace(/^62/, '0')
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
/** A share, or null when there is nothing to divide by. */
export const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null)

/** Tier the potential suggests: routine MICE counts as A. */
export const suggestedTier = (potentialNights: number, routineMice: boolean, s: Pick<SalesSettings, 'tierA' | 'tierB'>): Tier =>
  routineMice || potentialNights >= s.tierA ? 'A' : potentialNights >= s.tierB ? 'B' : 'C'

export interface DuplicateProbe {
  name: string
  npwp: string
  email: string
  phone: string
}
/** Accounts that look like this one, with the fields that match. */
export function duplicatesOf(probe: DuplicateProbe, accounts: readonly SalesAccount[], exceptId?: string) {
  return accounts
    .filter((a) => a.id !== exceptId && !a.mergedInto)
    .map((account) => {
      const match: string[] = []
      if (norm(probe.name) && norm(probe.name) === norm(account.name)) match.push('name')
      if (digits(probe.npwp) && digits(probe.npwp) === digits(account.npwp)) match.push('NPWP')
      if (probe.email.trim() && account.contacts.some((c) => c.email.toLowerCase() === probe.email.trim().toLowerCase())) match.push('email')
      if (digits(probe.phone).length > 6 && account.contacts.some((c) => digits(c.phone) === digits(probe.phone))) match.push('phone')
      return { account, match }
    })
    .filter((d) => d.match.length > 0)
}

/** Pairs of open accounts that share a name, NPWP, email or phone. */
export function duplicatePairs(accounts: readonly SalesAccount[]) {
  const open = accounts.filter((a) => a.status !== 'closed')
  return open.flatMap((a, i) => {
    const c = a.contacts[0]
    return duplicatesOf({ name: a.name, npwp: a.npwp, email: c?.email ?? '', phone: c?.phone ?? '' }, open.slice(i + 1)).map((d) => ({ a, b: d.account, match: d.match }))
  })
}

/** The last day an account counts as producing: the end of its last month, else the day it became active. */
export function lastProduction(a: Pick<SalesAccount, 'id' | 'activatedOn' | 'createdOn'>, production: readonly Production[]) {
  const month = production.filter((p) => p.accountId === a.id && p.roomNights > 0).reduce((m, p) => (p.month > m ? p.month : m), '')
  return { month: month || null, since: month ? `${month}-28` : (a.activatedOn ?? a.createdOn) }
}

export const productionOf = (accountId: string, production: readonly Production[], from = '', to = '9999-12') => {
  const rows = production.filter((p) => p.accountId === accountId && p.month >= from && p.month <= to)
  return { roomNights: sum(rows.map((r) => r.roomNights)), revenue: sum(rows.map((r) => r.revenue)) }
}

/** Seats whose records a seat sees: its own, and for a manager those that report to it. Null means everyone's. */
export function visibleSeats(me: Seat, seats: readonly Seat[], scopes: SalesState['scopes'] = {}): ReadonlySet<string> | null {
  const scope = scopeOf(scopes, me.position)
  if (scope === 'own') return new Set([me.id])
  if (scope === 'team') return new Set([me.id, ...seats.filter((s) => s.managerId === me.id).map((s) => s.id)])
  return null
}

export const isOverdue = (a: Activity, today: IsoDate) => Boolean(a.followUp && !a.followUp.doneAt && a.followUp.due < today)
/** Planned more than a day ago and still without a result. */
export const isUnreported = (a: Activity, today: IsoDate) => !a.doneAt && a.at.slice(0, 10) < addDays(today, -1)

export const weighted = (o: Pick<Opportunity, 'value' | 'stage'>, s: Pick<SalesSettings, 'probability'>) => (o.value * s.probability[o.stage]) / 100
export const isOpen = (o: Pick<Opportunity, 'stage'>) => OPEN_STAGES.includes(o.stage)
export const daysInStage = (o: Pick<Opportunity, 'stageSince'>, today: IsoDate) => daysBetween(o.stageSince, today)
export const isStalled = (o: Opportunity, s: SalesSettings, today: IsoDate) => isOpen(o) && daysInStage(o, today) > s.stalledDays
/** Won over won and lost in the last 90 days. */
export function winRate(list: readonly Opportunity[], today: IsoDate) {
  const closed = list.filter((o) => o.closedOn && o.closedOn >= addDays(today, -90))
  const won = closed.filter((o) => o.stage === 'won').length
  return { won, lost: closed.length - won, rate: ratio(won, closed.length) }
}

export function displacement(d: DisplacementInput) {
  const group = d.groupRooms * d.groupNights * d.groupRate + d.groupFb
  const transient = d.transientRooms * d.transientNights * d.bar * (1 + d.transientFbPct / 100)
  return { group, transient, net: Math.round(group - transient), barPct: d.bar > 0 ? (d.groupRate / d.bar) * 100 : null }
}
/** Why a group cannot be accepted as standard, in plain words; empty when it can. */
export function displacementIssues(d: DisplacementInput, s: Pick<SalesSettings, 'barFloorPct'>): string[] {
  const r = displacement(d)
  const issues: string[] = []
  if (r.net <= 0) issues.push('The group earns less than the guests it replaces.')
  if (r.barPct === null || r.barPct < s.barFloorPct) issues.push(`The rate is ${r.barPct === null ? 'not comparable with' : `${Math.round(r.barPct)}% of`} BAR, below the ${s.barFloorPct}% floor.`)
  return issues
}
export const latestDisplacement = (g: Pick<SalesGroup, 'displacements'>): Displacement | null => g.displacements.at(-1) ?? null
export const displacementAccepted = (g: Pick<SalesGroup, 'displacements'>) => latestDisplacement(g)?.decision === 'accept'

/** Why the proposal cannot go out yet, or null. */
export function proposalBlocker(o: Opportunity, groups: readonly SalesGroup[]): string | null {
  if (o.discount?.status === 'pending') return 'The discount waits for the DOSM.'
  if (!isGroupDeal(o.type)) return null
  const g = groups.find((x) => x.id === o.groupId)
  if (!g) return 'Open the group record and run displacement first.'
  return displacementAccepted(g) ? null : 'The DOSM has to accept the displacement first.'
}

export const groupValue = (g: SalesGroup) => {
  const d = latestDisplacement(g)
  return d ? displacement(d).group : g.budget
}
export const pickedUp = (g: Pick<SalesGroup, 'rooming'>) => sum(g.rooming.map((r) => r.rooms))
export const roomsHeld = (g: Pick<SalesGroup, 'rooms' | 'released'>) => g.rooms - g.released
export const received = (g: Pick<SalesGroup, 'payments'>) => sum(g.payments.map((p) => p.received))
export const holdsRooms = (g: Pick<SalesGroup, 'status'>) => g.status === 'tentative' || g.status === 'definite'
export const isLiveGroup = (g: Pick<SalesGroup, 'status'>) => g.status !== 'closed' && g.status !== 'cancelled'

/** The hold that already has the space in that time, if any. */
export const holdClash = (holds: SalesState['holds'], h: { spaceId: string; start: string; end: string }, exceptId?: string) =>
  holds.find((x) => x.id !== exceptId && x.spaceId === h.spaceId && overlaps(h.start, h.end, x.start, x.end)) ?? null

/** "Expiring" is an active contract in its last 60 days. */
export const isExpiring = (c: Pick<SalesContract, 'status' | 'to'>, today: IsoDate) => c.status === 'active' && daysBetween(today, c.to) <= 60
export const contractLabel = (c: Pick<SalesContract, 'status' | 'to'>, today: IsoDate) => (isExpiring(c, today) ? 'Expiring' : CONTRACT_STATUS.map[c.status])

/** Room nights the account brought to the contract's property inside its dates, against the commitment. */
export function achievement(c: Pick<SalesContract, 'accountId' | 'villaId' | 'from' | 'to' | 'commitment'>, production: readonly Production[]) {
  const actual = productionOf(c.accountId, production.filter((p) => p.villaId === c.villaId), c.from.slice(0, 7), c.to.slice(0, 7)).roomNights
  return { actual, pct: ratio(actual, c.commitment) }
}
/** What the renewal guideline says for a share of the commitment. */
export function renewalAdvice(pct: number | null): string {
  if (pct === null) return 'No commitment to compare'
  if (pct >= 1.1) return 'Renew, raise the rate, offer a MICE package'
  if (pct >= 1) return 'Renew at the same tier'
  if (pct >= 0.9) return 'Renew at the same rate'
  if (pct >= 0.7) return 'Lower the tier or the commitment'
  return 'Renegotiate before renewing'
}

/** Google at 3 of 5 or lower, an OTA at 6 of 10 or lower. */
export const isNegative = (r: { platform: ReviewPlatform; score: number }) => r.score <= PLATFORM_MAX[r.platform] * 0.6
export const reviewStatus = (r: Review) => (r.escalation ? (r.escalation.resolvedAt ? 'resolved' : 'escalated') : r.reply ? 'replied' : 'new')
export const hoursSince = (at: string, now: string) => Math.floor((new Date(now).getTime() - new Date(at).getTime()) / 3_600_000)

/** Records that use a master item, so nobody deletes one that is in use. */
export function masterUsage(s: SalesState, m: Pick<MasterItem, 'kind' | 'code' | 'label'>): number {
  switch (m.kind) {
    case 'source':
      return s.accounts.filter((a) => a.source === m.label).length
    case 'lost_reason':
      return s.opportunities.filter((o) => o.lost?.reason === m.label).length
    case 'segment':
      return s.accounts.filter((a) => a.segment === m.code).length + s.campaigns.filter((c) => c.segment === m.code).length
    case 'activity_type':
      return s.activities.filter((a) => a.type === m.code).length
    case 'season':
      return s.contracts.filter((c) => c.lines.some((l) => l.season === m.code)).length
    case 'comp_set':
      return 0
  }
}

export interface SalesAlert {
  /** Stable, so the same event never shows twice. */
  key: string
  type: string
  severity: 'high' | 'warning' | 'info'
  title: string
  detail: string
  to: string
  seatId: string | null
  villaId: string | null
  /** The record behind it, for example CTR-001. */
  source: string
  /** The day it started counting. */
  since: IsoDate
  due: IsoDate
  /** Three days without an action, or someone sent it up: it goes to the manager too. */
  escalated: boolean
  acknowledged: AlertAction | null
  /** Everything people did about it, oldest first. */
  log: readonly AlertAction[]
  resolved: { note: string; by: string; at: string } | null
}

export interface GroupTask {
  id: 'displacement' | 'contract' | 'deposit' | 'rooming' | 'beo' | 'settlement'
  label: string
  due: IsoDate
  done: boolean
  /** The position that does it. */
  who: Position
  /** The part of the group record where it happens. */
  page: string
}
/** What a group still needs before and after its event, in the order of its due dates. */
export function groupTasks(g: SalesGroup, settings: SalesSettings): GroupTask[] {
  const start = g.start.slice(0, 10)
  const option = g.optionDate ?? addDays(start, -30)
  const deposit = g.payments[0]
  const tasks: (GroupTask | false)[] = [
    { id: 'displacement', label: 'DOSM decision', due: addDays(option, -7), done: displacementAccepted(g), who: 'dosm', page: 'displacement' },
    { id: 'contract', label: 'Signed contract', due: option, done: g.contract !== null, who: 'sales_executive', page: '' },
    { id: 'deposit', label: 'First deposit', due: deposit?.due ?? option, done: deposit !== undefined && deposit.received >= deposit.amount, who: 'finance', page: 'finance' },
    g.rooms > 0 && { id: 'rooming', label: 'Rooming list', due: g.cutoff, done: pickedUp(g) >= roomsHeld(g) && roomsHeld(g) > 0, who: 'reservation', page: 'rooming' },
    { id: 'beo', label: 'Signed BEO', due: addDays(start, -settings.beoDays), done: Boolean(g.beo?.signed), who: 'banquet', page: 'beo' },
    { id: 'settlement', label: 'Settlement', due: addDays(g.end.slice(0, 10), 7), done: g.status === 'closed', who: 'finance', page: 'finance' },
  ]
  return tasks.filter((t): t is GroupTask => t !== false).sort((a, b) => a.due.localeCompare(b.due))
}

/** Days an approver has before a request counts as late. */
export const APPROVAL_DAYS = 3
export type ApprovalKind = 'contract' | 'discount' | 'displacement' | 'credit'
export interface ApprovalRequest {
  id: string
  kind: ApprovalKind
  recordId: string
  code: string
  title: string
  accountId: string
  villaId: string
  /** The seat that asked. */
  seatId: string | null
  at: IsoDate
  due: IsoDate
  /** Who signs now. */
  step: Position
}
/** Contracts, discounts, displacement and credit that wait for someone's signature, the oldest first. */
export function approvalQueue(s: Pick<SalesState, 'contracts' | 'opportunities' | 'groups' | 'accounts'>, today: IsoDate): ApprovalRequest[] {
  const asked = (history: { at: string; label: string }[], label: string) => history.filter((h) => h.label.startsWith(label)).at(-1)?.at.slice(0, 10) ?? today
  const list: Omit<ApprovalRequest, 'id' | 'due'>[] = []
  for (const c of s.contracts) if (c.status === 'waiting_dos' || c.status === 'waiting_gm') list.push({ kind: 'contract', recordId: c.id, code: `${c.code} v${c.version}`, title: 'Contract', accountId: c.accountId, villaId: c.villaId, seatId: c.ownerId, at: c.submittedOn ?? today, step: c.status === 'waiting_dos' ? 'dosm' : 'gm' })
  for (const o of s.opportunities) if (o.discount?.status === 'pending') list.push({ kind: 'discount', recordId: o.id, code: o.code, title: `${o.discount.pct}% discount on ${o.name}`, accountId: o.accountId, villaId: o.villaId, seatId: o.ownerId, at: asked(o.history, 'Discount waits'), step: 'dosm' })
  for (const g of s.groups) {
    const d = latestDisplacement(g)
    if (g.status === 'prospect' && d && !d.decision) list.push({ kind: 'displacement', recordId: g.id, code: g.code, title: `Displacement of ${g.name}`, accountId: g.accountId, villaId: g.villaId, seatId: g.ownerId, at: d.at.slice(0, 10), step: 'dosm' })
  }
  for (const a of s.accounts) if (a.credit?.status === 'pending') list.push({ kind: 'credit', recordId: a.id, code: a.code, title: `${a.credit.days} days credit`, accountId: a.id, villaId: a.villaId, seatId: a.ownerId, at: asked(a.history, 'Credit requested'), step: 'finance' })
  return list.map((r) => ({ ...r, id: `${r.kind}-${r.recordId}`, due: addDays(r.at, APPROVAL_DAYS) })).sort((a, b) => a.at.localeCompare(b.at))
}

/** Every alert the records raise on a day. */
export function alertsOf(s: SalesState, today: IsoDate): SalesAlert[] {
  const list: Omit<SalesAlert, 'escalated' | 'resolved' | 'acknowledged' | 'log'>[] = []
  const nameOf = (id: string) => s.accounts.find((a) => a.id === id)?.name ?? ''
  const add = (key: string, type: string, severity: SalesAlert['severity'], title: string, detail: string, to: string, seatId: string | null, since: IsoDate, record: { villaId?: string; accountId?: string | null; code: string }, due = since) =>
    list.push({ key, type, severity, title, detail, to, seatId, since, due, source: record.code, villaId: record.villaId ?? s.accounts.find((a) => a.id === record.accountId)?.villaId ?? null })

  for (const a of s.activities) {
    if (isOverdue(a, today)) add(`follow-up:${a.id}:${a.followUp!.due}`, 'Follow-up', 'high', `Follow-up overdue: ${nameOf(a.accountId)}`, a.followUp!.action, `/sales/activities/${a.id}`, a.ownerId, a.followUp!.due, a)
    if (isUnreported(a, today)) add(`unreported:${a.id}`, 'Not reported', 'warning', `No result yet: ${nameOf(a.accountId)}`, a.objective, `/sales/activities/${a.id}`, a.ownerId, a.at.slice(0, 10), a)
  }
  for (const a of s.accounts) {
    if (a.status !== 'active' || a.tier !== 'A') continue
    const since = lastProduction(a, s.production).since
    if (daysBetween(since, today) >= 60) add(`tier-a:${a.id}:${since}`, 'Production', 'high', `Tier A without production: ${a.name}`, `Nothing since ${since}`, `/sales/accounts/${a.id}`, a.ownerId, addDays(since, 60), a)
  }
  for (const o of s.opportunities) {
    if (isStalled(o, s.settings, today)) add(`stalled:${o.id}:${o.stage}`, 'Pipeline', 'warning', `Deal stuck: ${o.name}`, `${daysInStage(o, today)} days in one stage`, `/sales/pipeline/${o.id}`, o.ownerId, addDays(o.stageSince, s.settings.stalledDays), o)
    if (o.stage === 'tentative' && o.optionDate && daysBetween(today, o.optionDate) <= 2) add(`option:${o.id}:${o.optionDate}`, 'Option date', 'high', `Option ends ${o.optionDate}: ${o.name}`, 'Confirm with the client or the hold is released', `/sales/pipeline/${o.id}`, o.ownerId, addDays(o.optionDate, -2), o, o.optionDate)
  }
  for (const g of s.groups) {
    if (g.status !== 'definite') continue
    const start = g.start.slice(0, 10)
    const to = (page: string) => `/sales/groups/${g.id}/${page}`
    const beo = addDays(start, -s.settings.beoDays)
    if (!g.beo?.signed && daysBetween(today, beo) <= 7) add(`beo:${g.id}`, 'BEO', 'high', `BEO not signed: ${g.name}`, `Due ${beo}`, to('beo'), g.ownerId, addDays(beo, -7), g, beo)
    if (pickedUp(g) < roomsHeld(g) && daysBetween(today, g.cutoff) <= 7) add(`cutoff:${g.id}:${g.cutoff}`, 'Cut-off', 'high', `Rooming list incomplete: ${g.name}`, `${pickedUp(g)} of ${roomsHeld(g)} rooms named, cut-off ${g.cutoff}`, to('rooming'), g.ownerId, addDays(g.cutoff, -7), g, g.cutoff)
    for (const p of g.payments) if (p.received < p.amount && daysBetween(today, p.due) <= 3) add(`payment:${g.id}:${p.id}`, 'Deposit', 'high', `Payment due ${p.due}: ${g.name}`, 'Finance has not recorded it in full', to('finance'), g.ownerId, addDays(p.due, -3), g, p.due)
  }
  for (const c of s.contracts) {
    if (c.status !== 'active' || s.contracts.some((x) => x.previousId === c.id && x.status !== 'draft')) continue
    const left = daysBetween(today, c.to)
    const step = [7, 30, 60].find((d) => left <= d)
    if (step) add(`contract:${c.id}:${step}`, 'Contract', step === 60 ? 'info' : step === 30 ? 'warning' : 'high', `Contract ends in ${left} days: ${nameOf(c.accountId)}`, renewalAdvice(achievement(c, s.production).pct), `/sales/contracts/${c.id}`, c.ownerId, addDays(c.to, -step), c, c.to)
  }
  for (const r of s.reviews) {
    const day = r.at.slice(0, 10)
    if (!r.reply && day < today) add(`review:${r.id}`, 'Review', isNegative(r) ? 'high' : 'warning', `Review without a reply for a day: ${r.code}`, r.text, `/sales/reviews/${r.id}`, null, addDays(day, 1), r)
    if (r.escalation && !r.escalation.resolvedAt && daysBetween(r.escalation.at.slice(0, 10), today) >= 2) add(`fix:${r.id}`, 'Review', 'high', `Repair past 48 hours: ${r.code}`, `${r.escalation.department}, ${r.escalation.pic}`, `/sales/reviews/${r.id}`, null, addDays(r.escalation.at.slice(0, 10), 2), r)
    if (r.accountId && isNegative(r)) add(`account-review:${r.id}`, 'Review', 'warning', `Negative review from a guest of ${nameOf(r.accountId)}`, r.text, `/sales/accounts/${r.accountId}`, s.accounts.find((a) => a.id === r.accountId)?.ownerId ?? null, day, r)
  }

  const rank = { high: 0, warning: 1, info: 2 }
  return list
    .map((a) => {
      const log = s.alertActions.filter((x) => x.key === a.key)
      const last = (kind: AlertAction['kind']) => log.filter((x) => x.kind === kind).at(-1) ?? null
      const done = last('resolved')
      return { ...a, log, seatId: last('reassigned')?.toSeatId ?? a.seatId, acknowledged: last('acknowledged'), resolved: done && { note: done.note, by: done.by, at: done.at }, escalated: !done && (last('escalated') !== null || daysBetween(a.since, today) >= 3) }
    })
    .sort((a, b) => rank[a.severity] - rank[b.severity] || a.since.localeCompare(b.since))
}

/**
 * The daily check: accounts without production go dormant, options and contracts past their date
 * end. Running it twice on one day changes nothing the second time.
 */
export function runDailyCheck(s: SalesState, today: IsoDate): void {
  if (s.checkedOn === today) return
  const at = `${today}T06:00:00`
  const note = (history: { at: string; by: string; label: string; note: string }[], label: string, text = '') => history.push({ at, by: 'Daily check', label, note: text })
  for (const a of s.accounts) {
    if (a.status !== 'active' || daysBetween(lastProduction(a, s.production).since, today) < s.settings.dormantDays) continue
    a.status = 'dormant'
    a.reactivation = null
    note(a.history, 'Dormant', `${s.settings.dormantDays} days without production`)
  }
  for (const o of s.opportunities) {
    if (o.stage !== 'tentative' || !o.optionDate || o.optionDate >= today) continue
    setStage(o, 'lost', today)
    o.lost = { reason: 'Option date passed', note: '' }
    note(o.history, 'Lost', 'The option date passed without a confirmation')
  }
  for (const g of s.groups) {
    if (g.status !== 'tentative' || !g.optionDate || g.optionDate >= today) continue
    g.status = 'cancelled'
    s.holds = s.holds.filter((h) => h.groupId !== g.id)
    note(g.history, 'Hold released', 'The option date passed without a contract and deposit')
  }
  for (const c of s.contracts) {
    if (c.status !== 'active' || c.to >= today) continue
    c.status = 'expired'
    note(c.history, 'Expired', 'The rate code stopped with it')
  }
  s.checkedOn = today
}

export function setStage(o: Opportunity, stage: Stage, today: IsoDate) {
  o.stage = stage
  o.stageSince = today
  if (!isOpen(o)) o.closedOn = today
}

export const weekOf = (at: string) => startOfWeek(at.slice(0, 10))

/** A group, event or wedding deal still without its group record. */
export const needsGroup = (o: Opportunity) => isGroupDeal(o.type) && !o.groupId && isOpen(o)
