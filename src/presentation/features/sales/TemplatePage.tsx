import { useParams } from 'react-router'
import { COLOR_PART, SIDE } from '@/domain/sales/quotation'
import { FactGrid } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { when } from '../relations/shared'
import { Missing } from '../../ui/States'
import { Panel, SalesPage } from './kit'
import { QuotationDocument } from './QuotationDocument'
import { sampleDocument, TAX_KIND, taxKind } from './quotes'
import { TemplateActions } from './records'

export default function TemplatePage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const t = w.templates.find((x) => x.id === id)
        return (
          <>
            <PageBar fallback="/sales/templates" label="Templates" actions={t && <TemplateActions act={act} row={t} page />} />
            {!t ? <Missing what="template" /> : (
              <div className="space-y-4">
                <Panel title={t.name}>
                  <FactGrid
                    className="grid-cols-2 lg:grid-cols-4"
                    facts={[
                      ['Property', w.villaName(t.villaId)],
                      ['Default', t.isDefault ? 'Yes' : 'No'],
                      ['Tax', t.taxed ? `Service ${t.servicePct}%, PB1 ${t.pb1Pct}%` : TAX_KIND[taxKind(t)]],
                      ['Bank accounts', t.accounts.map((a) => `${a.bank} ${a.number}`).join(', ') || 'None'],
                      ['Logo', t.logo ? SIDE.map[t.logoSide] : 'None'],
                      ['Company details', SIDE.map[t.companySide]],
                      ['Headings', [t.showGroups && 'Groups', t.showSections && 'Sections'].filter(Boolean).join(' and ') || 'None'],
                      ['Changed', `${when(t.updatedAt)}, ${t.updatedBy}`],
                    ]}
                  />
                  <ul aria-label="Colours" className="mt-5 flex flex-wrap gap-2 text-xs">
                    {COLOR_PART.keys.map((p) => <li key={p} className="rounded-full border border-line px-3 py-1 font-medium" style={{ background: t.colors[p].bg, color: t.colors[p].text }}>{COLOR_PART.map[p]}</li>)}
                  </ul>
                </Panel>
                <p className="text-sm text-muted">Preview with sample lines</p>
                <QuotationDocument doc={sampleDocument(w, t)} />
              </div>
            )}
          </>
        )
      }}
    </SalesPage>
  )
}
