import { Link, useNavigate } from 'react-router'
import { Plus } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { campaignFigures } from '@/domain/sales/figures'
import { CAMPAIGN_STATUS, CHANNEL, SEGMENT, type Campaign } from '@/domain/sales/model'
import { ratio } from '@/domain/sales/rules'
import { addDays, daysBetween, shortDay, startOfWeek } from '@/lib/dates'
import { cn } from '@/lib/cn'
import { moneyCompact } from '@/lib/format'
import { StatusPill } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { PageBar } from '../../ui/PageBar'
import { StatTile } from '../../ui/StatTile'
import { ViewToggle } from '../../ui/ViewToggle'
import { CommandForm, Panel, SalesPage, SalesTable } from './kit'
import { campaignFields, readCampaign } from './recordFields'
import { CampaignActions } from './records'
import { FunnelChart, SpendChart } from './salesCharts'
import { CAMPAIGN_TONE, OBJECTIVE, options, roas, useFilters, villaOptions } from './useSales'
import { useSubPage } from '../../hooks/useSubPage'

/** S23: campaigns with their budget and what they brought back. */
export default function CampaignsPage() {
  const f = useFilters()
  const { sub } = useSubPage('/sales/campaigns')
  const navigate = useNavigate()
  return (
    <SalesPage>
      {(w, act) => {
        const base = w.campaigns.filter((c) => (!f.get('villa') || c.villaIds.includes(f.get('villa'))) && (!f.get('channel') || c.channels.some((x) => x === f.get('channel'))) && (!f.get('objective') || c.objective === f.get('objective')) && (!f.get('from') || c.to >= f.get('from')) && (!f.get('to') || c.from <= f.get('to')) && (!f.get('q') || `${c.name} ${c.code} ${c.promoCode}`.toLowerCase().includes(f.get('q').toLowerCase())))
        const status = f.get('status')
        const rows = base.filter((c) => !status || c.status === status)
        const figures = (c: Campaign) => campaignFigures(c, w)
        const sum = (list: readonly Campaign[], key: 'spend' | 'revenue' | 'pipeline') => list.reduce((n, c) => n + figures(c)[key], 0)
        const booking = base.filter((c) => c.objective === 'booking')
        const calendar = f.get('view') === 'calendar'
        if (sub === 'new' && w.may('createCampaign'))
          return (
            <>
              <PageBar fallback="/sales/campaigns" label="Campaigns" />
              <Panel title="Plan a campaign">
                <CommandForm
                  act={act}
                  command="createCampaign"
                  submit="Save plan"
                  done="Campaign planned"
                  onDone={(r) => navigate(`/sales/campaigns/${r.id}`)}
                  fields={campaignFields(w)}
                  input={readCampaign}
                />
              </Panel>
            </>
          )
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <ViewToggle value={calendar ? 'cards' : 'table'} cardsLabel="Calendar" onChange={(v) => f.set({ view: v === 'cards' ? 'calendar' : '' })} />
              {w.may('createCampaign') && (
                <Link to="/sales/campaigns/new" className={buttonStyles({ variant: 'accent' })}>
                  <Plus aria-hidden className="size-4" /> New campaign
                </Link>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label="Running" value={base.filter((c) => c.status === 'running').length} hint="Live now" active={status === 'running'} onClick={() => f.set({ status: status === 'running' ? '' : 'running' })} />
              <StatTile label="Ad spend" value={moneyCompact(sum(base, 'spend'))} hint={`Of ${moneyCompact(base.reduce((n, c) => n + c.budget, 0))} budget`} />
              <StatTile label="Attributed revenue" value={moneyCompact(sum(booking, 'revenue'))} hint={`${moneyCompact(sum(base, 'pipeline'))} pipeline from leads`} />
              <StatTile label="ROAS" value={roas(ratio(sum(booking, 'revenue'), sum(booking, 'spend')))} hint="Booking campaigns" active={f.get('objective') === 'booking'} onClick={() => f.set({ objective: f.get('objective') === 'booking' ? '' : 'booking' })} />
            </div>
            {calendar ? (
              <CampaignCalendar w={w} rows={rows} />
            ) : (
              <SalesTable
                label="Campaigns"
                f={f}
                today={w.today}
                rows={rows}
                total={w.campaigns.length}
                exportName="campaigns"
              part="campaigns"
                rowKey={(c) => c.id}
                href={(c) => `/sales/campaigns/${c.id}`}
                defaultSort={{ key: 'from', dir: 'desc' }}
                chips={[{ value: '', label: 'All', count: base.length }, ...CAMPAIGN_STATUS.keys.map((s) => ({ value: s as string, label: CAMPAIGN_STATUS.map[s], count: base.filter((c) => c.status === s).length }))]}
                selects={[
                  { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
                  { name: 'channel', label: 'Channel', options: options(CHANNEL.map, 'All channels') },
                  { name: 'objective', label: 'Objective', options: options(OBJECTIVE, 'Both objectives') },
                ]}
                search="Campaign or promo code"
                extra={
                  <>
                    <Input aria-label="Runs from" type="date" value={f.get('from')} onChange={(e) => f.set({ from: e.target.value })} className="h-10" />
                    <Input aria-label="Runs until" type="date" value={f.get('to')} onChange={(e) => f.set({ to: e.target.value })} className="h-10" />
                  </>
                }
                actions={(c) => <CampaignActions act={act} row={c} />}
                columns={[
                  { key: 'name', header: 'Campaign', value: (c) => c.name, cell: (c) => <>{c.name} <span className="block text-xs font-normal text-muted">{c.villaIds.map(w.villaName).join(', ')}</span></> },
                  { key: 'objective', header: 'Objective', value: (c) => c.objective, cell: (c) => OBJECTIVE[c.objective], hide: 'xl' },
                  { key: 'segment', header: 'Segment', value: (c) => SEGMENT.map[c.segment], cell: (c) => SEGMENT.map[c.segment], hide: 'xl' },
                  { key: 'channel', header: 'Channels', value: (c) => c.channels.join(), cell: (c) => c.channels.map((x) => CHANNEL.map[x]).join(', ') },
                  { key: 'from', header: 'Runs', value: (c) => c.from, cell: (c) => `${shortDay(c.from)} to ${shortDay(c.to)}` },
                  { key: 'budget', header: 'Budget', align: 'right', value: (c) => c.budget, cell: (c) => moneyCompact(c.budget), hide: 'lg' },
                  { key: 'spend', header: 'Spent', align: 'right', value: (c) => figures(c).spend, cell: (c) => moneyCompact(figures(c).spend) },
                  { key: 'back', header: 'Brought in', align: 'right', value: (c) => figures(c)[c.objective === 'lead' ? 'pipeline' : 'revenue'], cell: (c) => <>{moneyCompact(figures(c)[c.objective === 'lead' ? 'pipeline' : 'revenue'])}{c.objective === 'lead' && <span className="block text-xs text-muted">pipeline</span>}</> },
                  { key: 'roas', header: 'ROAS', align: 'right', value: (c) => figures(c).roas, cell: (c) => roas(figures(c).roas) },
                  { key: 'status', header: 'Status', value: (c) => c.status, cell: (c) => <StatusPill tone={CAMPAIGN_TONE[c.status]}>{CAMPAIGN_STATUS.map[c.status]}</StatusPill> },
                ]}
              />
            )}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <SpendChart w={w} campaigns={base} />
              <FunnelChart w={w} campaigns={booking} />
            </div>
          </div>
        )
      }}
    </SalesPage>
  )
}

const WEEKS = 16

/** Sixteen weeks, five back, with a bar per campaign. */
function CampaignCalendar({ w, rows }: { w: SalesWorkspace; rows: readonly Campaign[] }) {
  const from = addDays(startOfWeek(w.today), -35)
  const days = WEEKS * 7
  const at = (d: string) => (Math.min(days, Math.max(0, daysBetween(from, d))) / days) * 100
  const shown = rows.filter((c) => c.to >= from && c.from <= addDays(from, days))
  return (
    <Card className="overflow-x-auto">
      <div className="min-w-[44rem]">
        <div className="mb-3 grid text-xs text-muted" style={{ gridTemplateColumns: `repeat(${WEEKS / 2}, 1fr)` }}>
          {Array.from({ length: WEEKS / 2 }, (_, i) => <span key={i}>{shortDay(addDays(from, i * 14))}</span>)}
        </div>
        <div className="relative space-y-2 border-t border-line pt-3">
          <span aria-hidden className="absolute inset-y-0 w-px bg-accent" style={{ left: `${at(w.today)}%` }} />
          {shown.map((c) => (
            <div key={c.id} className="relative h-9">
              <Link to={`/sales/campaigns/${c.id}`} title={`${c.name}, ${shortDay(c.from)} to ${shortDay(c.to)}`} className={cn('absolute flex h-full items-center overflow-hidden rounded-full px-3 text-xs font-medium whitespace-nowrap', c.status === 'running' ? 'bg-success-soft text-success' : 'bg-control text-body')} style={{ left: `${at(c.from)}%`, width: `${Math.max(4, at(c.to) - at(c.from))}%` }}>
                {c.name}
              </Link>
            </div>
          ))}
          {shown.length === 0 && <p className="text-sm text-muted">No campaign in these weeks.</p>}
        </div>
      </div>
    </Card>
  )
}
