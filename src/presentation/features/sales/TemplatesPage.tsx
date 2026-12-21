import { Plus, Star } from 'lucide-react'
import { Link } from 'react-router'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { SalesPage, SalesTable } from './kit'
import { when } from '../relations/shared'
import { TAX_KIND, taxKind } from './quotes'
import { TemplateActions } from './records'
import { options, useFilters, villaOptions } from './useSales'

/** The letterheads, colours, terms and bank accounts quotations print with, per property. */
export default function TemplatesPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const q = f.get('q').toLowerCase()
        const rows = w.templates.filter((t) => (!f.get('villa') || t.villaId === f.get('villa')) && (!f.get('tax') || taxKind(t) === f.get('tax')) && (!q || `${t.name} ${t.companyName}`.toLowerCase().includes(q)))
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">Each property prints with its default template until someone picks another one on the deal.</p>
              {w.may('saveTemplate') && <Link to="/sales/templates/new" className={buttonStyles({ variant: 'accent' })}><Plus aria-hidden className="size-4" /> Template</Link>}
            </div>
            <SalesTable
              label="Quotation templates"
              f={f}
              today={w.today}
              rows={rows}
              total={w.templates.length}
              rowKey={(t) => t.id}
              href={(t) => `/sales/templates/${t.id}`}
              search="Template or company"
              part="admin"
              selects={[{ name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') }, { name: 'tax', label: 'Tax', options: options(TAX_KIND, 'Any tax setting') }]}
              actions={(t) => <TemplateActions act={act} row={t} />}
              columns={[
                { key: 'name', header: 'Template', value: (t) => t.name, cell: (t) => <>{t.name}<span className="block text-xs font-normal text-muted">{t.companyName}</span></> },
                { key: 'villa', header: 'Property', value: (t) => w.villaName(t.villaId), cell: (t) => w.villaName(t.villaId) },
                { key: 'tax', header: 'Tax', value: taxKind, cell: (t) => TAX_KIND[taxKind(t)], hide: 'lg' },
                { key: 'accounts', header: 'Bank accounts', align: 'right', value: (t) => t.accounts.length, cell: (t) => t.accounts.length || 'None', hide: 'xl' },
                { key: 'default', header: 'Default', value: (t) => Number(t.isDefault), cell: (t) => (t.isDefault ? <Tag tone="success"><Star aria-hidden className="size-3" /> Default</Tag> : 'No') },
                { key: 'updated', header: 'Changed', value: (t) => t.updatedAt, cell: (t) => <>{when(t.updatedAt)}<span className="block text-xs text-muted">{t.updatedBy}</span></>, hide: 'xl' },
              ]}
            />
          </div>
        )
      }}
    </SalesPage>
  )
}
