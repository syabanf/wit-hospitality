import { Link, useParams } from 'react-router'
import type { AlertAction } from '@/domain/sales/model'
import { alertsOf } from '@/domain/sales/rules'
import { daysBetween, fullDay } from '@/lib/dates'
import { plural } from '@/lib/format'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { when } from '../relations/shared'
import { DialogButton } from './actions'
import { CommandForm, Panel, SalesPage } from './kit'
import { personOptions } from './recordFields'
import { ALERT_TONE, alertState, SEVERITY, SEVERITY_TONE } from './useSales'

const DID: Record<AlertAction['kind'], string> = { acknowledged: 'Saw it', reassigned: 'Handed it over', escalated: 'Sent it up', resolved: 'Resolved it' }

/** S29, one alert: what raised it, who answers it, what they did and how it closes. */
export default function AlertPage() {
  const { key = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const a = alertsOf(w, w.today).find((x) => x.key === key)
        if (!a) return <><PageBar fallback="/sales/alerts" label="Sales alerts" /><Missing what="alert" /></>
        const state = alertState(a, w.today)
        return (
          <RecordPage
            fallback="/sales/alerts"
            label="Sales alerts"
            title={a.title}
            tag={<><Tag tone={SEVERITY_TONE[a.severity]}>{SEVERITY[a.severity]}</Tag><Tag tone={ALERT_TONE[state]}>{state}</Tag></>}
            actions={<Link to={a.to} className={buttonStyles({ variant: 'card' })}>Open {a.source}</Link>}
            facts={[
              ['What', a.detail],
              ['Type', a.type],
              ['PIC', a.seatId ? w.seatName(a.seatId) : 'Marketing'],
              ['Property', a.villaId ? w.villaName(a.villaId) : 'All'],
              ['Created', fullDay(a.since)],
              ['Due', fullDay(a.due)],
              ['Aging', plural(daysBetween(a.since, w.today), 'day')],
              ['Escalation', a.escalated ? 'With the manager' : 'No'],
            ]}
          >
            {!a.resolved && (
              <Panel title="Answer the alert">
                <CommandForm act={act} command="resolveAlert" id={a.key} submit="Resolve" done="Alert resolved" fields={[{ name: 'note', label: 'What you did', wide: true }]} input={(v) => ({ key: a.key, note: v.text('note') })} />
                <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                  {!a.acknowledged && w.may('acknowledgeAlert') && <Button size="sm" variant="soft" loading={act.busy === `ack-${a.key}`} onClick={() => void act.run('acknowledgeAlert', { key: a.key, note: '' }, 'Marked as seen', `ack-${a.key}`)}>I have seen it</Button>}
                  {w.may('reassignAlert') && (
                    <DialogButton title="Hand the alert over" label="Reassign">
                      {(close) => <CommandForm act={act} command="reassignAlert" submit="Hand over" done="Alert handed over" onDone={close} fields={[{ name: 'toSeatId', label: 'To', type: 'select', options: personOptions(w, 'Pick a person') }, { name: 'note', label: 'Note' }]} input={(v) => ({ key: a.key, toSeatId: v.text('toSeatId'), note: v.text('note') })} />}
                    </DialogButton>
                  )}
                  {w.may('escalateAlert') && !a.escalated && (
                    <DialogButton title="Send it to the manager" label="Escalate">
                      {(close) => <CommandForm act={act} command="escalateAlert" submit="Send up" done="Sent to the manager" onDone={close} fields={[{ name: 'note', label: 'Why', wide: true }]} input={(v) => ({ key: a.key, note: v.text('note') })} />}
                    </DialogButton>
                  )}
                </div>
              </Panel>
            )}
            <Panel title="History">
              {a.log.length === 0 ? <p className="text-sm text-muted">Nobody has answered it yet.</p> : (
                <ol className="space-y-1.5 text-sm">
                  {a.log.map((x) => <li key={x.at + x.kind}><span className="font-medium">{x.by}</span>, {when(x.at)}: {DID[x.kind]}{x.toSeatId && ` to ${w.seatName(x.toSeatId)}`}{x.note && `. ${x.note}`}</li>)}
                </ol>
              )}
            </Panel>
          </RecordPage>
        )
      }}
    </SalesPage>
  )
}
