import { Link } from 'react-router'
import { FileUp, Plus, UsersRound } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { ACCOUNT_STATUS, SEGMENT, TIERS, type SalesAccount } from '@/domain/sales/model'
import { GroupedColumns } from '../../charts/GroupedColumns'
import { seriesColor } from '../../charts/colors'
import { duplicatePairs, lastProduction, productionOf } from '@/domain/sales/rules'
import { longMonth, shortDay } from '@/lib/dates'
import { count, moneyCompact } from '@/lib/format'
import { useAccess } from '../../hooks/useAccess'
import { StatusPill, Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Tabs } from '../../ui/Tabs'
import { StatTile } from '../../ui/StatTile'
import { ChartCard } from './ChartCard'
import { SalesPage, SalesTable } from './kit'
import { segmentOptions } from './recordFields'
import { AccountActions } from './records'
import { ACCOUNT_TONE, options, ownerOptions, useFilters, villaOptions } from './useSales'
import { WebsiteEnquiries } from './WebsiteEnquiries'

/** The next open step on an account, from its activities. */
const nextStep = (w: SalesWorkspace, a: SalesAccount) => w.activities.filter((x) => x.accountId === a.id && x.followUp && !x.followUp.doneAt).sort((x, y) => x.followUp!.due.localeCompare(y.followUp!.due))[0]?.followUp

/** S04: every company in scope, with its owner, tier and what it brought this year; website requests sit beside it. */
export default function AccountsPage() {
  const f = useFilters()
  const { can } = useAccess()
  const website = can('booking', 'view')
  const sales = can('sales', 'view')
  const tab = website && (!sales || f.get('tab') === 'website') ? 'website' : 'accounts'
  return (
    <div className="space-y-4">
      {website && sales && (
        <Tabs
          label="Accounts or website"
          value={tab}
          onChange={(v) => f.set({ tab: v === 'accounts' ? '' : v })}
          options={[
            { value: 'accounts', label: 'Accounts' },
            { value: 'website', label: 'From the website' },
          ]}
        />
      )}
      {tab === 'website' ? <WebsiteEnquiries /> : <Accounts />}
    </div>
  )
}

function Accounts() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const q = f.get('q').toLowerCase()
        const year = w.today.slice(0, 4)
        const base = w.accounts.filter(
          (a) =>
            (!q || [a.name, a.npwp, a.code, a.city, ...a.contacts.map((c) => c.name)].some((v) => v.toLowerCase().includes(q))) &&
            (!f.get('villa') || a.villaId === f.get('villa')) &&
            (!f.get('segment') || a.segment === f.get('segment')) &&
            (!f.get('owner') || a.ownerId === f.get('owner') || (f.get('owner') === 'none' && !a.ownerId)) &&
            (!f.get('tier') || a.tier === f.get('tier')),
        )
        const followUp = (a: SalesAccount) => a.status !== 'closed' && nextStep(w, a) !== undefined
        const matches = (a: SalesAccount, status: string) => !status || (status === 'follow-up' ? followUp(a) : a.status === status)
        const rows = base.filter((a) => matches(a, f.get('status')))
        const pairs = duplicatePairs(base).length
        const tiers = [...TIERS, null]
        const statuses = ACCOUNT_STATUS.keys.filter((s) => s !== 'closed')
        const inCell = (s: string, t: (typeof tiers)[number]) => base.filter((a) => a.status === s && a.tier === t).length
        const tile = (s: string) => ({ active: f.get('status') === s, onClick: () => f.set({ status: f.get('status') === s ? '' : s }) })
        return (
          <>
            <div className="mb-4 flex flex-wrap justify-end gap-2">
              {w.may('mergeAccounts') && (
                <Link to="/sales/accounts/dormant" className={buttonStyles({ variant: 'card' })}>
                  <UsersRound aria-hidden className="size-4" /> Dormant and duplicates
                </Link>
              )}
              {w.may('importLeads') && (
                <Link to="/sales/import" className={buttonStyles({ variant: 'card' })}>
                  <FileUp aria-hidden className="size-4" /> Import
                </Link>
              )}
              {w.may('createLead') && (
                <Link to="/sales/accounts/new" className={buttonStyles({ variant: 'accent' })}>
                  <Plus aria-hidden className="size-4" /> New lead
                </Link>
              )}
            </div>
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label="Active" value={base.filter((a) => a.status === 'active').length} hint="All assigned" {...tile('active')} />
              <StatTile label="New leads" value={base.filter((a) => a.status === 'new').length} hint="Waiting for qualification" {...tile('new')} />
              <StatTile label="Dormant" value={base.filter((a) => a.status === 'dormant').length} hint={`${w.settings.dormantDays} days without production`} {...tile('dormant')} />
              <StatTile label="Possible duplicates" value={pairs} hint="A manager reviews them" to="/sales/accounts/dormant?tab=duplicates" />
            </div>
            <SalesTable
              label="Accounts"
              f={f}
              today={w.today}
              rows={rows}
              total={w.accounts.length}
              rowKey={(a) => a.id}
              href={(a) => `/sales/accounts/${a.id}`}
              search="Company, contact or NPWP"
              exportName="accounts"
              part="accounts"
              chips={[
                { value: '', label: 'All', count: base.length },
                ...ACCOUNT_STATUS.keys.map((s) => ({ value: s as string, label: ACCOUNT_STATUS.map[s], count: base.filter((a) => a.status === s).length })),
                { value: 'follow-up', label: 'Follow-up open', count: base.filter(followUp).length },
              ]}
              selects={[
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
                { name: 'segment', label: 'Segment', options: segmentOptions(w, 'All segments') },
                { name: 'owner', label: 'Owner', options: [...ownerOptions(w, 'All owners'), { value: 'none', label: 'Nobody yet' }] },
                { name: 'tier', label: 'Tier', options: options({ A: 'Tier A', B: 'Tier B', C: 'Tier C' }, 'All tiers') },
              ]}
              actions={(a) => <AccountActions act={act} row={a} />}
              columns={[
                { key: 'code', header: 'ID', value: (a) => a.code, cell: (a) => <span className="font-mono text-xs">{a.code}</span> },
                { key: 'name', header: 'Company', value: (a) => a.name, cell: (a) => <span className="font-medium">{a.name}</span> },
                { key: 'segment', header: 'Segment', value: (a) => SEGMENT.map[a.segment], cell: (a) => SEGMENT.map[a.segment], hide: 'xl' },
                { key: 'villa', header: 'Property', value: (a) => w.villaName(a.villaId), cell: (a) => w.villaName(a.villaId), hide: 'lg' },
                { key: 'contact', header: 'PIC', value: (a) => a.contacts[0]?.name, cell: (a) => a.contacts[0]?.name ?? 'None', hide: 'xl' },
                { key: 'owner', header: 'Owner', value: (a) => w.seatName(a.ownerId), cell: (a) => <span className={a.ownerId ? '' : 'text-accent-text'}>{w.seatName(a.ownerId)}</span> },
                { key: 'tier', header: 'Tier', value: (a) => a.tier, cell: (a) => (a.tier ? <Tag tone={a.tier === 'A' ? 'accent' : 'neutral'}>{a.tier}</Tag> : 'Not set') },
                { key: 'status', header: 'Status', value: (a) => ACCOUNT_STATUS.map[a.status], cell: (a) => <StatusPill tone={ACCOUNT_TONE[a.status]}>{ACCOUNT_STATUS.map[a.status]}</StatusPill> },
                { key: 'last', header: 'Last production', value: (a) => lastProduction(a, w.production).month, cell: (a) => { const m = lastProduction(a, w.production).month; return m ? longMonth(`${m}-01`) : 'None' }, hide: 'xl' },
                { key: 'nights', header: 'Nights this year', align: 'right', value: (a) => productionOf(a.id, w.production, `${year}-01`).roomNights, cell: (a) => count(productionOf(a.id, w.production, `${year}-01`).roomNights), total: count },
                { key: 'revenue', header: 'Revenue this year', align: 'right', value: (a) => productionOf(a.id, w.production, `${year}-01`).revenue, cell: (a) => moneyCompact(productionOf(a.id, w.production, `${year}-01`).revenue), total: moneyCompact },
                { key: 'next', header: 'Next step', value: (a) => nextStep(w, a)?.due, cell: (a) => { const n = nextStep(w, a); return n ? <span className={n.due < w.today ? 'text-accent-text' : ''}>{n.action}, {shortDay(n.due)}</span> : <span className="text-muted">None</span> }, hide: 'lg' },
              ]}
            />
            <ChartCard w={w} className="mt-4" title="Accounts by status and tier" note="Number of accounts, with the filters above" data={{ head: ['Status', ...tiers.map((t) => (t ? `Tier ${t}` : 'No tier'))], rows: statuses.map((s) => [ACCOUNT_STATUS.map[s], ...tiers.map((t) => inCell(s, t))]) }}>
              <GroupedColumns className="h-56" label="Accounts by status and tier" labels={statuses.map((s) => ACCOUNT_STATUS.map[s])} series={tiers.map((t, i) => ({ id: t ?? 'none', label: t ? `Tier ${t}` : 'No tier', color: seriesColor(i + 1) }))} values={tiers.map((t) => statuses.map((s) => inCell(s, t)))} format={count} />
            </ChartCard>
          </>
        )
      }}
    </SalesPage>
  )
}
