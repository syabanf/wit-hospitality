import { Link, useNavigate } from 'react-router'
import { Plus } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { DEAL_TYPE, STAGE, type Opportunity } from '@/domain/sales/model'
import { daysInStage, isOpen, isStalled, weighted, winRate } from '@/domain/sales/rules'
import { addMonths, fullDay, longMonth, shortDay } from '@/lib/dates'
import { moneyCompact, percent, plural } from '@/lib/format'
import { StatusPill, Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Select } from '../../ui/Field'
import { PageBar } from '../../ui/PageBar'
import { StatTile } from '../../ui/StatTile'
import { ViewToggle } from '../../ui/ViewToggle'
import { EmptyState } from '../../ui/States'
import { CommandForm, Panel, SalesPage, SalesTable } from './kit'
import { dealFields, readDeal } from './recordFields'
import { DealActions } from './records'
import { ForecastChart, LostChart, StageChart, WinRateChart } from './salesCharts'
import { accountOptions, options, ownerOptions, STAGE_TONE, useFilters, villaOptions, type Filters, type SalesAct } from './useSales'
import { useSubPage } from '../../hooks/useSubPage'

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)

/** S11: open deals by stage as a board or a list, the forecast, and why deals were lost. */
export default function PipelinePage() {
  const f = useFilters()
  const { sub } = useSubPage('/sales/pipeline')
  const navigate = useNavigate()
  return (
    <SalesPage>
      {(w, act) => {
        const base = w.opportunities.filter(
          (o) =>
            (!f.get('villa') || o.villaId === f.get('villa')) &&
            (!f.get('owner') || o.ownerId === f.get('owner')) &&
            (!f.get('type') || o.type === f.get('type')) &&
            (!f.get('close') || o.expectedClose.startsWith(f.get('close'))) &&
            (!f.get('q') || `${o.name} ${o.code} ${w.accountName(o.accountId)}`.toLowerCase().includes(f.get('q').toLowerCase())),
        )
        const open = base.filter(isOpen)
        const wins = winRate(base, w.today)
        const view = f.get('view')
        const months = [-1, 0, 1, 2, 3, 4, 5, 6].map((n) => addMonths(`${w.today.slice(0, 7)}-01`, n))
        const selects = [
          { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
          { name: 'owner', label: 'Owner', options: ownerOptions(w, 'All owners') },
          { name: 'type', label: 'Type', options: options(DEAL_TYPE.map, 'All types') },
          { name: 'close', label: 'Expected close', options: [{ value: '', label: 'Any close date' }, ...months.map((m) => ({ value: m.slice(0, 7), label: longMonth(m) }))] },
        ]
        if (sub === 'new' && w.may('createOpportunity'))
          return (
            <>
              <PageBar fallback="/sales/pipeline" label="Pipeline" />
              <Panel title="New deal">
                <DealForm w={w} act={act} account={f.get('account')} onDone={(id) => navigate(`/sales/pipeline/${id}`)} />
              </Panel>
            </>
          )
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <ViewToggle value={view === 'list' ? 'table' : 'cards'} cardsLabel="Board" onChange={(v) => f.set({ view: v === 'table' ? 'list' : '' })} />
              <Button variant={view === 'lost' ? 'solid' : 'card'} aria-pressed={view === 'lost'} onClick={() => f.set({ view: view === 'lost' ? '' : 'lost' })}>
                Lost deals
              </Button>
              {w.may('createOpportunity') && (
                <Link to="/sales/pipeline/new" className={buttonStyles({ variant: 'accent' })}>
                  <Plus aria-hidden className="size-4" /> New deal
                </Link>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label="Open pipeline" value={moneyCompact(sum(open.map((o) => o.value)))} hint={plural(open.length, 'deal')} onClick={() => f.set({ view: 'list', status: 'open' })} />
              <StatTile label="Weighted forecast" value={moneyCompact(sum(open.map((o) => weighted(o, w.settings))))} hint="Value times the chance of each stage" onClick={() => f.set({ view: 'list', status: 'open' })} />
              <StatTile label="Won, last 90 days" value={wins.rate === null ? 'N/A' : percent(wins.rate, { digits: 0 })} hint={`${wins.won} won, ${wins.lost} lost`} onClick={() => f.set({ view: 'list', status: 'won' })} />
              <StatTile label="Stuck" value={open.filter((o) => isStalled(o, w.settings, w.today)).length} hint={`Over ${w.settings.stalledDays} days in one stage`} onClick={() => f.set({ view: 'list', status: 'stuck' })} />
            </div>
            {view === 'lost' ? <LostView w={w} act={act} f={f} rows={base.filter((o) => o.stage === 'lost')} /> : view === 'list' ? <DealList w={w} act={act} rows={base} selects={selects} f={f} /> : (
              <>
                <div className="flex flex-wrap gap-2">
                  {selects.map((s) => (
                    <Select key={s.name} compact tone="card" aria-label={s.label} value={f.get(s.name)} options={s.options} onChange={(e) => f.set({ [s.name]: e.target.value })} />
                  ))}
                </div>
                <Board w={w} rows={base} />
              </>
            )}
            {view !== 'lost' && (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <StageChart w={w} deals={open} />
                <ForecastChart w={w} deals={base} />
                <WinRateChart w={w} deals={base} />
                <LostChart w={w} deals={base} />
              </div>
            )}
          </div>
        )
      }}
    </SalesPage>
  )
}

function DealForm({ w, act, account, onDone }: { w: SalesWorkspace; act: SalesAct; account: string; onDone: (id: string) => void }) {
  const a = w.accounts.find((x) => x.id === account)
  return (
    <CommandForm
      act={act}
      command="createOpportunity"
      submit="Open deal"
      done="Deal opened"
      onDone={(r) => onDone(r.id)}
      fields={[{ name: 'accountId', label: 'Account', type: 'select', options: accountOptions(w), value: account, hint: 'Qualified accounts only.' }, ...dealFields(w, { villaId: a?.villaId })]}
      input={(v) => ({ accountId: v.text('accountId'), ...readDeal(v) })}
    />
  )
}

function Board({ w, rows }: { w: SalesWorkspace; rows: readonly Opportunity[] }) {
  return (
    <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      {STAGE.keys.map((stage) => {
        const deals = rows.filter((o) => o.stage === stage).sort((a, b) => b.value - a.value)
        return (
          <section key={stage} aria-label={STAGE.map[stage]} className="w-72 shrink-0 snap-start rounded-card bg-raised p-3 2xl:w-auto 2xl:grow 2xl:basis-0">
            <header className="mb-3 px-1">
              <h2 className="flex items-center justify-between gap-2 text-sm font-semibold">
                {STAGE.map[stage]} <span className="text-muted tabular">{deals.length}</span>
              </h2>
              <p className="text-xs text-muted tabular">
                {moneyCompact(sum(deals.map((o) => o.value)))} · {w.settings.probability[stage]}% chance
              </p>
            </header>
            <ul className="space-y-2.5">
              {deals.map((o) => (
                <li key={o.id}>
                  <Link to={`/sales/pipeline/${o.id}`} className="block rounded-panel border border-line bg-card p-3.5 text-sm shadow-card transition-shadow hover:shadow-float">
                    <span className="font-medium">{o.name}</span>
                    <span className="block text-xs text-muted">{w.accountName(o.accountId)}</span>
                    <span className="mt-2 block font-semibold tabular">{moneyCompact(o.value)}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Tag tone="neutral">{DEAL_TYPE.map[o.type]}</Tag>
                      {isStalled(o, w.settings, w.today) && <Tag tone="accent">{daysInStage(o, w.today)} days here</Tag>}
                      {o.optionDate && o.stage === 'tentative' && <Tag tone="warning">Option {shortDay(o.optionDate)}</Tag>}
                      {o.discount?.status === 'pending' && <Tag tone="warning">Discount waits</Tag>}
                    </span>
                    <span className="mt-2 block text-xs text-muted">
                      {w.seatName(o.ownerId)} · {o.closedOn ? `closed ${shortDay(o.closedOn)}` : `closes ${shortDay(o.expectedClose)}`}
                    </span>
                  </Link>
                </li>
              ))}
              {deals.length === 0 && <li className="px-1 text-xs text-muted">No deal here.</li>}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function DealList({ w, act, rows, selects, f }: { w: SalesWorkspace; act: SalesAct; rows: readonly Opportunity[]; selects: Parameters<typeof SalesTable>[0]['selects']; f: ReturnType<typeof useFilters> }) {
  const tests: Record<string, (o: Opportunity) => boolean> = { '': () => true, open: isOpen, stuck: (o) => isStalled(o, w.settings, w.today) }
  const test = tests[f.get('status')] ?? ((o: Opportunity) => o.stage === f.get('status'))
  return (
    <SalesTable
      label="Deals"
      f={f}
      today={w.today}
      rows={rows.filter(test)}
      total={w.opportunities.length}
      search="Deal or company"
      selects={selects}
      exportName="pipeline"
              part="pipeline"
      actions={(o) => <DealActions act={act} row={o} />}
      rowKey={(o) => o.id}
      href={(o) => `/sales/pipeline/${o.id}`}
      chips={[{ value: '', label: 'All', count: rows.length }, { value: 'open', label: 'Open', count: rows.filter(isOpen).length }, ...STAGE.keys.map((s) => ({ value: s as string, label: STAGE.map[s], count: rows.filter((o) => o.stage === s).length })), { value: 'stuck', label: 'Stuck', count: rows.filter(tests.stuck!).length }]}
      columns={[
        { key: 'code', header: 'ID', value: (o) => o.code, cell: (o) => <span className="font-mono text-xs">{o.code}</span> },
        { key: 'name', header: 'Deal', value: (o) => o.name, cell: (o) => <span className="font-medium">{o.name}</span> },
        { key: 'account', header: 'Account', value: (o) => w.accountName(o.accountId), cell: (o) => w.accountName(o.accountId) },
        { key: 'type', header: 'Type', value: (o) => DEAL_TYPE.map[o.type], cell: (o) => DEAL_TYPE.map[o.type], hide: 'xl' },
        { key: 'villa', header: 'Property', value: (o) => w.villaName(o.villaId), cell: (o) => w.villaName(o.villaId), hide: 'xl' },
        { key: 'owner', header: 'Owner', value: (o) => w.seatName(o.ownerId), cell: (o) => w.seatName(o.ownerId), hide: 'lg' },
        { key: 'stage', header: 'Stage', value: (o) => STAGE.map[o.stage], cell: (o) => <StatusPill tone={STAGE_TONE[o.stage]}>{STAGE.map[o.stage]}</StatusPill> },
        { key: 'value', header: 'Value', align: 'right', value: (o) => o.value, cell: (o) => moneyCompact(o.value), total: moneyCompact },
        { key: 'chance', header: 'Probability', align: 'right', value: (o) => w.settings.probability[o.stage], cell: (o) => `${w.settings.probability[o.stage]}%`, hide: 'xl' },
        { key: 'weighted', header: 'Weighted', align: 'right', value: (o) => weighted(o, w.settings), cell: (o) => moneyCompact(weighted(o, w.settings)), hide: 'lg' },
        { key: 'option', header: 'Option date', value: (o) => o.optionDate, cell: (o) => (o.optionDate ? shortDay(o.optionDate) : 'None'), hide: 'xl' },
        { key: 'updated', header: 'Last update', value: (o) => o.history.at(-1)?.at, cell: (o) => shortDay((o.history.at(-1)?.at ?? o.stageSince).slice(0, 10)), hide: 'xl' },
        { key: 'days', header: 'Days in stage', align: 'right', value: (o) => daysInStage(o, w.today), cell: (o) => daysInStage(o, w.today), hide: 'xl' },
        { key: 'close', header: 'Closes', value: (o) => o.expectedClose, cell: (o) => shortDay(o.closedOn ?? o.expectedClose) },
      ]}
    />
  )
}

function LostView({ w, act, rows, f }: { w: SalesWorkspace; act: SalesAct; rows: readonly Opportunity[]; f: Filters }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <LostChart w={w} deals={rows} />
        <WinRateChart w={w} deals={w.opportunities} />
      </div>
      <SalesTable
        label="Lost deals"
        f={f}
        today={w.today}
        rows={rows}
        total={rows.length}
        exportName="lost-deals"
              part="pipeline"
        rowKey={(o) => o.id}
        href={(o) => `/sales/pipeline/${o.id}`}
        actions={(o) => <DealActions act={act} row={o} />}
        empty={<EmptyState title="No deal lost" />}
        columns={[
          { key: 'name', header: 'Deal', value: (o) => o.name, cell: (o) => o.name },
          { key: 'account', header: 'Account', value: (o) => w.accountName(o.accountId), cell: (o) => w.accountName(o.accountId) },
          { key: 'reason', header: 'Reason', value: (o) => o.lost?.reason, cell: (o) => o.lost?.reason ?? 'Not given' },
          { key: 'note', header: 'Note', value: (o) => o.lost?.note, cell: (o) => o.lost?.note || 'None' },
          { key: 'value', header: 'Value', align: 'right', value: (o) => o.value, cell: (o) => moneyCompact(o.value), total: moneyCompact },
          { key: 'on', header: 'Lost on', value: (o) => o.closedOn, cell: (o) => (o.closedOn ? fullDay(o.closedOn) : 'None') },
        ]}
      />
    </div>
  )
}
