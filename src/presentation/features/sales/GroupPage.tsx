import { Link } from 'react-router'
import { GROUP_STATUS, isGroupDeal, POSITION, type SalesGroupStatus } from '@/domain/sales/model'
import { displacementAccepted, groupTasks, isLiveGroup } from '@/domain/sales/rules'
import { addDays, fullDay, shortDay } from '@/lib/dates'
import { money, plural } from '@/lib/format'
import { Tag } from '../../ui/Badge'
import { DataTable } from '../../ui/DataTable'
import { FactGrid } from '../../ui/Headline'
import { Steps, type Step } from '../../ui/Steps'
import { AttachmentList } from '../shared/Attachments'
import { GroupShell, type GroupProps } from './GroupShell'
import { CommandButton, CommandForm, FoldCard, Panel } from './kit'

const LADDER: readonly SalesGroupStatus[] = ['enquiry', 'prospect', 'tentative', 'definite', 'actualized', 'closed']

/** S14: a group from enquiry to closing, with what it still needs. */
export default function GroupPage() {
  return <GroupShell part="">{(p) => <Enquiry {...p} />}</GroupShell>
}

function Enquiry({ w, act, g }: GroupProps) {
  const at = LADDER.indexOf(g.status)
  const start = g.start.slice(0, 10)
  const hint: Partial<Record<SalesGroupStatus, string>> = { prospect: 'After displacement', tentative: g.optionDate ? `Option until ${shortDay(g.optionDate)}` : 'With an option date', definite: 'Signed contract and first deposit', actualized: shortDay(start), closed: 'Invoice paid, feedback in' }
  const steps: Step[] = LADDER.map((s, i) => ({ id: s, label: GROUP_STATUS.map[s], hint: hint[s], state: g.status === 'cancelled' ? 'upcoming' : i < at || g.status === 'closed' ? 'done' : i === at ? 'current' : 'upcoming' }))
  const tasks = groupTasks(g, w.settings)
  const needed = tasks.filter((t) => t.id === 'contract' || t.id === 'deposit')
  const deal = w.opportunities.find((o) => o.id === g.opportunityId)
  const linkable = w.opportunities.filter((o) => o.accountId === g.accountId && o.villaId === g.villaId && !o.groupId && isGroupDeal(o.type))
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        {(g.status === 'enquiry' || (g.status === 'prospect' && !displacementAccepted(g))) && (
          <Panel title="Displacement comes first">
            <p className="text-sm">
              {g.displacements.length ? 'The DOSM has to accept the calculation.' : 'The Revenue Manager compares the group with the guests it replaces.'}{' '}
              <Link to={`/sales/groups/${g.id}/displacement`} className="font-medium text-accent-text hover:underline">Open displacement</Link>
            </p>
          </Panel>
        )}
        {(g.status === 'tentative' || (g.status === 'prospect' && displacementAccepted(g))) && w.may('holdGroup') && (
          <Panel title={g.status === 'tentative' ? 'Move the option date' : 'Hold the group'}>
            <CommandForm act={act} command="holdGroup" variant={g.status === 'tentative' ? 'card' : 'accent'} submit={g.status === 'tentative' ? 'Move it' : 'Hold'} done="Group held" fields={[{ name: 'optionDate', label: 'Client confirms by', type: 'date', value: g.optionDate ?? addDays(w.today, 7) }]} input={(v) => ({ id: g.id, optionDate: v.text('optionDate') })} />
          </Panel>
        )}
        {g.status === 'tentative' && (
          <Panel title="Make it definite">
            <ul className="mb-4 space-y-2 text-sm">
              {needed.map((t) => (
                <li key={t.id} className="flex items-center gap-2">
                  <Tag tone={t.done ? 'success' : 'warning'}>{t.done ? 'Done' : 'Missing'}</Tag> {t.label}
                </li>
              ))}
            </ul>
            {!g.contract && (
              <CommandForm
                act={act}
                command="attachGroupContract"
                submit="File contract"
                done="Contract filed"
                fields={[{ name: 'file', label: 'Signed group contract', type: 'file', wide: true }]}
                input={async (v) => {
                  const file = await act.upload(v.file('file'))
                  if (!file) throw new Error('Attach the signed contract.')
                  return { id: g.id, file }
                }}
              />
            )}
            {needed.every((t) => t.done) && <CommandButton act={act} command="confirmGroup" input={{ id: g.id }} variant="accent" done="Group is definite">Mark definite</CommandButton>}
          </Panel>
        )}
        {g.status === 'definite' && start <= w.today && (
          <Panel title="The event has started">
            <CommandButton act={act} command="actualizeGroup" input={{ id: g.id }} variant="accent" done="Event recorded">Mark as taken place</CommandButton>
          </Panel>
        )}
        <Panel title="Operations readiness">
          <DataTable
            label="Operations readiness"
            rows={tasks}
            rowKey={(t) => t.id}
            columns={[
              { key: 'task', header: 'Task', cell: (t) => <Link to={`/sales/groups/${g.id}${t.page && `/${t.page}`}`} className="font-medium hover:underline">{t.label}</Link> },
              { key: 'due', header: 'Deadline', cell: (t) => fullDay(t.due) },
              { key: 'who', header: 'PIC', cell: (t) => (t.who === 'sales_executive' ? w.seatName(g.ownerId) : POSITION.map[t.who]) },
              { key: 'status', header: 'Status', cell: (t) => <Tag tone={t.done ? 'success' : t.due < w.today && isLiveGroup(g) ? 'accent' : 'neutral'}>{t.done ? 'Done' : t.due < w.today && isLiveGroup(g) ? 'Late' : 'Open'}</Tag> },
            ]}
          />
        </Panel>
        <Panel title="Enquiry">
          <FactGrid
            className="grid-cols-1 sm:grid-cols-2"
            facts={[
              ['Rooms and nights', g.rooms ? `${plural(g.rooms, 'room')}, ${plural(g.nights, 'night')}` : 'No rooms'],
              ['Function spaces', w.holds.filter((h) => h.groupId === g.id).map((h) => w.spaces.find((s) => s.id === h.spaceId)?.name).join(', ') || 'None held'],
              ['Option date', g.optionDate ? fullDay(g.optionDate) : 'None'],
              ['Food and drinks', g.fbNeeds || 'Not told yet'],
              ['Client budget', g.budget ? money(g.budget) : 'Not told yet'],
              ['Rooming cut-off', fullDay(g.cutoff)],
              ['Owner', w.seatName(g.ownerId)],
              ['Deal', deal ? <Link key="deal" to={`/sales/pipeline/${deal.id}`} className="text-accent-text hover:underline">{deal.name}</Link> : 'None'],
              ['Feedback', g.feedback || 'After the event'],
            ]}
          />
          {!deal && linkable.length > 0 && w.may('linkGroup') && (
            <div className="mt-5">
              <CommandForm act={act} command="linkGroup" variant="card" submit="Link the deal" done="Deal linked" fields={[{ name: 'opportunityId', label: 'Link a deal of this account', type: 'select', wide: true, options: linkable.map((o) => ({ value: o.id, label: `${o.name} (${o.code})` })) }]} input={(v) => ({ id: g.id, opportunityId: v.text('opportunityId') })} />
            </div>
          )}
          {g.contract && <div className="mt-4"><AttachmentList files={[g.contract]} /></div>}
        </Panel>
        {isLiveGroup(g) && g.status !== 'actualized' && w.may('cancelGroup') && (
          <FoldCard title="Cancel the group" hint="Spaces it holds become free.">
            <CommandForm act={act} command="cancelGroup" variant="solid" submit="Cancel group" done="Group cancelled" fields={[{ name: 'reason', label: 'Reason', wide: true }]} input={(v) => ({ id: g.id, reason: v.text('reason') })} />
          </FoldCard>
        )}
      </div>
      <Panel title="Status" className="self-start">
        <Steps label="Group status" steps={steps} />
      </Panel>
    </div>
  )
}
