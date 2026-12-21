import { Link, useParams } from 'react-router'
import { CONNECTOR, CONNECTOR_INFO } from '@/domain/sales/model'
import { fullDay } from '@/lib/dates'
import { count, plural } from '@/lib/format'
import { StatusPill } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { FactGrid, Headline } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { when } from '../relations/shared'
import { Missing } from '../../ui/States'
import { CommandButton, Panel, SalesPage } from './kit'
import { DIRECTION, RUN_LABEL, RUN_TONE } from './useSales'

/** S36, one run: what it read and wrote, each error, and the retry. */
export default function IntegrationRunPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const r = w.runs.find((x) => x.id === id)
        if (!r) return <><PageBar fallback="/sales/integrations" label="Integration center" /><Missing what="run" /></>
        const retries = w.runs.filter((x) => x.retryOf === r.id)
        const link = (runId: string) => <Link key={runId} to={`/sales/integrations/${runId}`} className="mr-2 font-mono text-xs text-accent-text hover:underline">{runId}</Link>
        return (
          <>
            <PageBar fallback="/sales/integrations" label="Integration center" actions={r.status !== 'success' && w.may('retryRun') && <CommandButton act={act} command="retryRun" variant="accent" input={{ id: r.id }} done="Run repeated">Retry</CommandButton>} />
            <div className="space-y-4">
              <Card>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-muted">{r.id}</p>
                    <Headline>{CONNECTOR.map[r.connector]}</Headline>
                    <p className="mt-1 text-sm text-muted">Simulated. {CONNECTOR_INFO[r.connector].brings}.</p>
                  </div>
                  <StatusPill tone={RUN_TONE[r.status]}>{RUN_LABEL[r.status]}</StatusPill>
                </div>
                <FactGrid
                  className="grid-cols-2 lg:grid-cols-4"
                  facts={[
                    ['Property', w.villaName(r.villaId)],
                    ['Direction', DIRECTION[CONNECTOR_INFO[r.connector].direction]],
                    ['Days read', `${fullDay(r.from)} to ${fullDay(r.to)}`],
                    ['Started by', r.by],
                    ['Started', when(r.startedAt)],
                    ['Ended', when(r.endedAt)],
                    ['Records', `${count(r.read)} read, ${count(r.written)} written`],
                    ['Retry of', r.retryOf ? link(r.retryOf) : 'First try'],
                    ['Repeated by', retries.length > 0 ? retries.map((x) => link(x.id)) : 'Nothing'],
                  ]}
                />
              </Card>
              <Panel title={plural(r.errors.length, 'error')}>
                {r.errors.length === 0 ? <p className="text-sm text-muted">Every record went through.</p> : (
                  <DataTable label="Errors" rows={r.errors} rowKey={(e) => e.record + e.message} columns={[{ key: 'record', header: 'Record', cell: (e) => <span className="font-mono text-xs">{e.record}</span> }, { key: 'message', header: 'What went wrong', cell: (e) => e.message }]} />
                )}
              </Panel>
            </div>
          </>
        )
      }}
    </SalesPage>
  )
}
