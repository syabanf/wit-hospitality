import { Link, useLocation } from 'react-router'
import { isSystemCategory, KIND_LABEL } from '@/domain/finance'
import { money } from '@/lib/format'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { CategoryForm } from './CategoryForm'

/** One income or expense category, reached from Finance and from Master data. */
export default function CategoryPage() {
  const { finance } = useServices()
  const { can } = useAccess()
  const { pathname } = useLocation()
  const resource = useResource('finance.categories', () => finance.categories())
  const bar = { fallback: pathname.startsWith('/master') ? '/master/categories' : '/finance/categories', label: 'Categories' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="category" back={{ to: bar.fallback, label: 'Back to categories' }}>
      {(d) => {
        const c = d.categories.find((x) => x.id === id)
        if (id && !c) return <><PageBar {...bar} /><Missing what="category" /></>
        return (
          <RecordPage
            {...bar}
            title={c?.name}
            tag={c && <StatusPill tone={c.active ? 'success' : 'neutral'}>{c.active ? 'Active' : 'Archived'}</StatusPill>}
            actions={c && <Link to={`/finance/transactions?category=${c.id}`} className={buttonStyles({ variant: 'card' })}>Its entries</Link>}
            facts={c && [
              ['Kind', KIND_LABEL[c.kind]],
              ['Enabled for', c.villaIds.map((v) => d.catalog.villas.find((x) => x.id === v)?.name ?? v).join(', ') || 'Every villa'],
              ['Entries, 30 days', c.count30],
              ['Total, 30 days', money(c.total30)],
              ['Set by', isSystemCategory(c.id) ? 'The system, always active' : 'Your team'],
            ]}
          >
            {can('master', c ? 'edit' : 'create') && <CategoryForm initial={c} villas={d.catalog.villas} save={(input) => (c ? finance.updateCategory(c.id, input) : finance.createCategory(input))} onDone={() => saved({ title: c ? `Saved ${c.name}` : 'Added the category' })} onCancel={back} />}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
