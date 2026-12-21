import { Link } from 'react-router'
import { intervalLabel, MAINTENANCE_CATEGORY_LABEL, PLAN_STATE_LABEL } from '@/domain/maintenance'
import { fullDay } from '@/lib/dates'
import { money } from '@/lib/format'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { PlanForm } from './PlanForm'
import { PLAN_TONE } from './tones'

/** One preventive plan: when it falls due, its jobs, and the form that changes it. */
export default function PlanPage() {
  const { maintenance } = useServices()
  const { can } = useAccess()
  const resource = useResource('maintenance.plans', () => maintenance.plans())
  const bar = { fallback: '/maintenance/preventive', label: 'Preventive plans' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="plan" back={{ to: bar.fallback, label: 'Back to the plans' }}>
      {(d) => {
        const p = d.plans.find((x) => x.id === id)
        if (id && !p) return <><PageBar {...bar} /><Missing what="plan" /></>
        return (
          <RecordPage
            {...bar}
            title={p?.title}
            tag={p && <Tag tone={PLAN_TONE[p.state]}>{PLAN_STATE_LABEL[p.state]}</Tag>}
            actions={p && <Link to={p.openWorkOrderId ? `/maintenance/work-orders/${p.openWorkOrderId}` : `/maintenance/work-orders?status=all&q=${encodeURIComponent(p.title)}`} className={buttonStyles({ variant: 'card' })}>{p.openWorkOrderId ? 'Open job' : 'Past jobs'}</Link>}
            facts={p && [
              ['Villa', p.villaName],
              ['Where', p.assetName || p.unitCode || 'The whole villa'],
              ['Category', MAINTENANCE_CATEGORY_LABEL[p.category]],
              ['Interval', intervalLabel(p)],
              ['Who', p.vendorName || p.assigneeName || 'Unassigned'],
              ['Last done', p.lastDoneOn ? fullDay(p.lastDoneOn) : 'Never'],
              ['Next due', fullDay(p.nextDue)],
              ['Estimate', money(p.estimatedCost)],
            ]}
          >
            {can('maintenance', p ? 'edit' : 'create') && <PlanForm initial={p} catalog={d.catalog} assets={d.assets} vendors={d.vendors} employees={d.employees} today={d.today} save={(input) => (p ? maintenance.updatePlan(p.id, input) : maintenance.createPlan(input))} onDone={() => saved({ title: p ? `Saved ${p.title}` : 'Added the plan' })} onCancel={back} />}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
