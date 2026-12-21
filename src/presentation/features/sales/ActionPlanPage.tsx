import { Link, useParams } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { MEETING_LABEL, PRIORITY } from '@/domain/sales/model'
import { fullDay } from '@/lib/dates'
import { Tag } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { FactGrid, Headline } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { Missing } from '../../ui/States'
import { CommandForm, Panel, SalesPage } from './kit'
import { PlanActions } from './records'
import { PLAN_STATE, PLAN_TONE, planState } from './useSales'

/** The page of a record someone wrote down by its number, or null when no such number exists. */
function linkOf(w: SalesWorkspace, reference: string) {
  const at = <T extends { id: string; code: string }>(list: readonly T[], path: string) => {
    const r = list.find((x) => x.code.toLowerCase() === reference.trim().toLowerCase())
    return r && `/sales/${path}/${r.id}`
  }
  return at(w.accounts, 'accounts') ?? at(w.opportunities, 'pipeline') ?? at(w.groups, 'groups') ?? at(w.contracts, 'contracts') ?? at(w.campaigns, 'campaigns') ?? at(w.reviews, 'reviews') ?? at(w.activities, 'activities') ?? null
}

/** S27, one action: the meeting it came from, the record it is about, and the proof it got done. */
export default function ActionPlanPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const p = w.actionPlans.find((x) => x.id === id)
        if (!p) return <><PageBar fallback="/sales/action-plans" label="Action plans" /><Missing what="action" /></>
        const to = linkOf(w, p.reference)
        const mayClose = !p.done && (p.picId === w.me.id || ['admin', 'dosm', 'sales_manager'].includes(w.me.position))
        const others = w.actionPlans.filter((x) => x.id !== p.id && x.meeting === p.meeting && x.date === p.date)
        const state = planState(p, w.today)
        return (
          <>
            <PageBar fallback="/sales/action-plans" label="Action plans" actions={<PlanActions act={act} row={p} page />} />
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-4">
                <Card>
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <Headline>{p.action}</Headline>
                    <Tag tone={PLAN_TONE[state]}>{PLAN_STATE[state]}</Tag>
                  </div>
                  <FactGrid
                    className="grid-cols-2 lg:grid-cols-3"
                    facts={[
                      ['PIC', w.seatName(p.picId)],
                      ['Due', fullDay(p.due)],
                      ['Priority', PRIORITY.map[p.priority]],
                      ['Property', p.villaId ? w.villaName(p.villaId) : 'Whole company'],
                      ['Reference', to ? <Link key="ref" to={to} className="text-accent-text hover:underline">{p.reference}</Link> : p.reference || 'None'],
                      ['Completed', p.done ? fullDay(p.done.on) : 'Not yet'],
                    ]}
                  />
                </Card>
                <Panel title="Completion">
                  {p.done ? (
                    <p className="text-sm">{p.done.note}</p>
                  ) : mayClose ? (
                    <CommandForm act={act} command="completeActionPlan" id={p.id} submit="Mark done" done="Action finished" fields={[{ name: 'note', label: 'What you did', type: 'textarea', hint: 'Needed to close the action.' }]} input={(v) => ({ id: p.id, note: v.text('note') })} />
                  ) : (
                    <p className="text-sm text-muted">{w.seatName(p.picId)} closes this action.</p>
                  )}
                </Panel>
              </div>
              <Panel title={`${MEETING_LABEL[p.meeting]}, ${fullDay(p.date)}`}>
                <p className="text-sm whitespace-pre-line">{p.notes}</p>
                {others.length > 0 && (
                  <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
                    {others.map((x) => <li key={x.id}><Link to={`/sales/action-plans/${x.id}`} className="text-accent-text hover:underline">{x.action}</Link></li>)}
                  </ul>
                )}
              </Panel>
            </div>
          </>
        )
      }}
    </SalesPage>
  )
}
