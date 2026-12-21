import { useState } from 'react'
import { useSearchParams } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import type { Attachment } from '@/domain/attachment'
import type { CommandResult, SalesCommand, SalesCommands } from '@/domain/sales/commands'
import { addMonths } from '@/lib/dates'
import { PLATFORM_MAX, type SalesLogEntry, type AccountStatus, type ActionPlan, type Activity, type CampaignStatus, type Position, type Review, type ReviewStatus, type SalesGroupStatus, type Seat, type Sentiment, type Stage } from '@/domain/sales/model'
import type { ApprovalKind, SalesAlert } from '@/domain/sales/rules'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import type { Tone } from '../../ui/Badge'
import { fieldErrors } from '../../ui/fieldErrors'
import { useToast } from '../../ui/useToast'
import { shrink } from '../shared/shrink'

export const ACCOUNT_TONE: Record<AccountStatus, Tone> = { new: 'info', active: 'success', dormant: 'warning', closed: 'neutral' }
export const STAGE_TONE: Record<Stage, Tone> = { prospect: 'neutral', proposal: 'info', negotiation: 'warning', tentative: 'accent', won: 'success', lost: 'neutral' }
export const GROUP_TONE: Record<SalesGroupStatus, Tone> = { enquiry: 'neutral', prospect: 'info', tentative: 'warning', definite: 'success', actualized: 'success', closed: 'neutral', cancelled: 'neutral' }
export const CAMPAIGN_TONE: Record<CampaignStatus, Tone> = { planned: 'neutral', scheduled: 'info', running: 'success', ended: 'warning', evaluated: 'neutral' }
export const REVIEW_TONE: Record<ReviewStatus, Tone> = { new: 'warning', replied: 'success', escalated: 'accent', resolved: 'neutral' }
export const SENTIMENT_TONE: Record<Sentiment, Tone> = { positive: 'success', neutral: 'neutral', negative: 'accent' }
export const scoreText = (r: Pick<Review, 'score' | 'platform'>) => `${r.score} of ${PLATFORM_MAX[r.platform]}`
export const CONTRACT_TONE: Record<string, Tone> = { Draft: 'neutral', 'Waiting DOS': 'warning', 'Waiting GM': 'warning', 'Sent to client': 'info', Active: 'success', Expiring: 'accent', Expired: 'neutral', Renewed: 'neutral' }

/** Runs sales commands: one busy form at a time, its field errors, and a toast with the outcome. */
export interface SalesAct {
  w: SalesWorkspace
  /** The form or button at work: its command, plus the record when a page repeats the form. */
  busy: string | null
  failed: { key: string; errors: Record<string, string> } | null
  run: <C extends SalesCommand>(command: C, input: SalesCommands[C] | (() => Promise<SalesCommands[C]>), done: string, key?: string) => Promise<CommandResult | null>
  upload: (file: File | null) => Promise<Attachment | null>
}

export function useSales() {
  const { sales } = useServices()
  const toast = useToast()
  const resource = useResource('sales.workspace', () => sales.workspace())
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState<SalesAct['failed']>(null)

  const act: Omit<SalesAct, 'w'> = {
    busy,
    failed,
    async run(command, input, done, key = command) {
      setBusy(key)
      setFailed(null)
      try {
        const result = await sales.run(command, typeof input === 'function' ? await input() : input)
        toast({ title: done, description: result.summary })
        resource.reload()
        return result
      } catch (error) {
        const errors = fieldErrors(error)
        setFailed({ key, errors })
        toast({ tone: 'danger', title: 'Not saved', description: Object.values(errors)[0] })
        return null
      } finally {
        setBusy(null)
      }
    },
    upload: async (file) => (file ? sales.upload(await shrink(file)) : null),
  }
  return { resource, act }
}

/** Filters kept in the URL, so Back returns to the list as it was. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  return {
    get: (key: string) => params.get(key) ?? '',
    set(next: Record<string, string>) {
      const search = new URLSearchParams(params)
      for (const [k, v] of Object.entries(next)) if (v) search.set(k, v)
      else search.delete(k)
      if (!('page' in next)) search.delete('page')
      setParams(search, { replace: true })
    },
    active: (keys: readonly string[]) => keys.some((k) => params.get(k)),
    clear: () => setParams({}, { replace: true }),
  }
}
export type Filters = ReturnType<typeof useFilters>

export const options = <K extends string>(map: Record<K, string>, any?: string) => [...(any ? [{ value: '', label: any }] : []), ...(Object.entries(map) as [K, string][]).map(([value, label]) => ({ value, label }))]
export const villaOptions = (w: SalesWorkspace, any?: string) => [...(any ? [{ value: '', label: any }] : []), ...w.catalog.villas.map((v) => ({ value: v.id, label: v.name }))]
/** People who own accounts and deals, inside the reader's team. */
export function ownerOptions(w: SalesWorkspace, any?: string) {
  const team = w.seats.filter((s) => s.active && ['sales_executive', 'sales_manager', 'dosm'].includes(s.position))
  return [...(any ? [{ value: '', label: any }] : []), ...team.map((s) => ({ value: s.id, label: s.name }))]
}
export const accountOptions = (w: SalesWorkspace, any = 'Pick an account', open = true) => [{ value: '', label: any }, ...w.accounts.filter((a) => !open || a.status !== 'closed').map((a) => ({ value: a.id, label: `${a.name} (${a.code})` }))]
/** Room types of a property, by name: contracts and rooming lists print the name. */
export const roomTypeOptions = (w: SalesWorkspace, villaId: string) => w.catalog.groups.filter((g) => g.villaId === villaId).map((g) => ({ value: g.name, label: g.name }))
/** Positions that read the executive page. */
export const EXECUTIVE: readonly Position[] = ['gm', 'dosm', 'owner', 'admin']
export const OBJECTIVE = { booking: 'Bookings', lead: 'Leads' } as const
/** Revenue for each rupiah of ad spend, "4.2x"; free campaigns and lead campaigns have none. */
export const roas = (v: number | null) => (v === null ? 'N/A' : `${v.toFixed(1)}x`)
export const SALES_REPORT = { production: 'Production', targets: 'Target against actual', accounts: 'Accounts', lost: 'Lost business', activity: 'Sales activity', marketing: 'Marketing', reputation: 'Reputation' } as const
export type ReportSlug = keyof typeof SALES_REPORT
/** Records a scheduled report would hold, for the simulated delivery. */
export const SCHEDULE_ROWS: Record<ReportSlug, (w: SalesWorkspace, villaId: string | null) => number> = (() => {
  const rows = (pick: (w: SalesWorkspace) => readonly { villaId?: string }[]) => (w: SalesWorkspace, villaId: string | null) => pick(w).filter((r) => !villaId || !r.villaId || r.villaId === villaId).length
  return { production: rows((w) => w.production), targets: rows((w) => w.targets), accounts: rows((w) => w.accounts), lost: rows((w) => w.opportunities.filter((o) => o.stage === 'lost')), activity: (w) => w.activities.length, marketing: (w) => w.campaigns.length, reputation: rows((w) => w.reviews) }
})()
export const DIRECTION = { read: 'Into sales', write: 'Out of sales', both: 'Both ways' } as const
export const RUN_LABEL = { success: 'Success', partial: 'With errors', failed: 'Failed' } as const
export const RUN_TONE: Record<keyof typeof RUN_LABEL, Tone> = { success: 'success', partial: 'warning', failed: 'accent' }
export const SEAT_STATE = { active: 'Active', disabled: 'Disabled', locked: 'Locked' } as const
export const SEAT_TONE: Record<keyof typeof SEAT_STATE, Tone> = { active: 'success', disabled: 'neutral', locked: 'accent' }
export const seatState = (s: Pick<Seat, 'active' | 'locked'>) => (!s.active ? 'disabled' : s.locked ? 'locked' : 'active')
export const PLAN_STATE = { open: 'Open', late: 'Overdue', done: 'Completed' } as const
export const PLAN_TONE: Record<keyof typeof PLAN_STATE, Tone> = { open: 'neutral', late: 'accent', done: 'success' }
export const planState = (p: ActionPlan, today: string) => (p.done ? 'done' : p.due < today ? 'late' : 'open')
export const SEVERITY = { high: 'High', warning: 'Warning', info: 'Info' } as const
export const SEVERITY_TONE: Record<SalesAlert['severity'], Tone> = { high: 'accent', warning: 'warning', info: 'info' }
/** Open follow-ups, for the aging chart. */
export const followUpItems = (list: readonly Activity[]) => list.filter((a) => a.followUp && !a.followUp.doneAt).map((a) => ({ ownerId: a.ownerId, due: a.followUp!.due }))
/** The next twelve months from this one, as YYYY-MM. */
export const monthsAhead = (today: string, n = 12) => Array.from({ length: n }, (_, i) => addMonths(`${today.slice(0, 7)}-01`, i).slice(0, 7))

export const alertPath = (key: string) => `/sales/alerts/${encodeURIComponent(key)}`
export const alertState = (a: SalesAlert, today: string) => (a.resolved ? 'Resolved' : a.due < today ? 'Overdue' : a.acknowledged ? 'Seen' : 'Open')
export const ALERT_TONE = { Resolved: 'success', Overdue: 'accent', Seen: 'info', Open: 'neutral' } as const
export const APPROVAL_KIND: Record<ApprovalKind, string> = { contract: 'Contract', discount: 'Discount', displacement: 'Displacement', credit: 'Credit' }
export const AUDIT_ACTION: Record<SalesLogEntry['action'], string> = { create: 'Create', update: 'Update', delete: 'Delete', approve: 'Approve', reject: 'Send back', status: 'Change status', export: 'Export' }
/** What an audit line's record is called. */
export const kindOf = (entity: string) => entity.replace(/^sales-?/, '').replace(/^./, (c) => c.toUpperCase()) || 'Command'
