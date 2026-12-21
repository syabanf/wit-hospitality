import { Link } from 'react-router'
import { Plus, ShieldCheck } from 'lucide-react'
import { CONTRACT_STATUS, CONTRACT_TYPE, type SalesContract } from '@/domain/sales/model'
import { achievement, contractLabel, isExpiring } from '@/domain/sales/rules'
import { addDays, fullDay, shortDay } from '@/lib/dates'
import { count } from '@/lib/format'
import { StatusPill, Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Input } from '../../ui/Field'
import { StatTile } from '../../ui/StatTile'
import { Meter, SalesPage, SalesTable } from './kit'
import { ContractActions } from './records'
import { CommitmentChart, ExpiryChart } from './salesCharts'
import { CONTRACT_TONE, options, ownerOptions, useFilters, villaOptions } from './useSales'

const WAITS: Record<string, string> = { waiting_dos: 'Director of Sales', waiting_gm: 'General Manager', sent: 'Client' }

/** S20: contract rates, how much of each commitment came in, and which end soon. */
export default function ContractsPage() {
  const f = useFilters()
  return (
    <SalesPage>
      {(w, act) => {
        const base = w.contracts.filter((c) => (!f.get('villa') || c.villaId === f.get('villa')) && (!f.get('type') || c.type === f.get('type')) && (!f.get('owner') || c.ownerId === f.get('owner')) && (!f.get('from') || c.to >= f.get('from')) && (!f.get('to') || c.to <= f.get('to')) && (!f.get('q') || `${c.code} ${w.accountName(c.accountId)} ${c.rateCode}`.toLowerCase().includes(f.get('q').toLowerCase())))
        const status = f.get('status')
        const pick = (s: string) => f.set({ status: status === s ? '' : s })
        const waiting = (c: SalesContract) => c.status === 'waiting_dos' || c.status === 'waiting_gm'
        const renewing = (c: SalesContract) => c.status === 'renewed' || (c.previousId !== null && c.status !== 'active' && c.status !== 'expired') || isExpiring(c, w.today)
        const rows = base.filter((c) => !status || (status === 'expiring' ? isExpiring(c, w.today) : status === 'approvals' ? waiting(c) : status === 'renewals' ? renewing(c) : c.status === status))
        const pct = (c: (typeof rows)[number]) => achievement(c, w.production).pct
        return (
          <>
            <div className="mb-4 flex flex-wrap justify-end gap-2">
              <Link to="/sales/approvals" className={buttonStyles({ variant: 'card' })}>
                <ShieldCheck aria-hidden className="size-4" /> Approvals
              </Link>
              {w.may('createContract') && (
                <Link to="/sales/contracts/new" className={buttonStyles({ variant: 'accent' })}>
                  <Plus aria-hidden className="size-4" /> New contract
                </Link>
              )}
            </div>
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label="Active" value={base.filter((c) => c.status === 'active').length} hint="Current versions" active={status === 'active'} onClick={() => pick('active')} />
              <StatTile label="Awaiting approval" value={base.filter(waiting).length} hint="DOS or GM" active={status === 'approvals'} onClick={() => pick('approvals')} />
              <StatTile label="Expiring" value={base.filter((c) => isExpiring(c, w.today)).length} hint="Next 60 days" active={status === 'expiring'} onClick={() => pick('expiring')} />
              <StatTile label="Renewals" value={base.filter(renewing).length} hint="Drafted or due" active={status === 'renewals'} onClick={() => pick('renewals')} />
            </div>
            <SalesTable
              label="Contracts"
              f={f}
              today={w.today}
              rows={rows}
              total={w.contracts.length}
              search="Company, contract or rate code"
              exportName="sales-contracts"
              part="contracts"
              rowKey={(c) => c.id}
              href={(c) => `/sales/contracts/${c.id}`}
              defaultSort={{ key: 'to', dir: 'asc' }}
              chips={[
                { value: '', label: 'All', count: base.length },
                { value: 'approvals', label: 'Approvals', count: base.filter(waiting).length },
                { value: 'expiring', label: 'Expiring', count: base.filter((c) => isExpiring(c, w.today)).length },
                { value: 'renewals', label: 'Renewals', count: base.filter(renewing).length },
                ...(['draft', 'sent', 'active', 'expired', 'renewed'] as const).map((s) => ({ value: s as string, label: CONTRACT_STATUS.map[s], count: base.filter((c) => c.status === s).length })),
              ]}
              selects={[
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
                { name: 'type', label: 'Type', options: options(CONTRACT_TYPE.map, 'All types') },
                { name: 'owner', label: 'Owner', options: ownerOptions(w, 'All owners') },
              ]}
              extra={
                <>
                  <Input aria-label="Ends from" type="date" value={f.get('from')} onChange={(e) => f.set({ from: e.target.value })} className="h-10" />
                  <Input aria-label="Ends until" type="date" value={f.get('to')} onChange={(e) => f.set({ to: e.target.value })} className="h-10" />
                </>
              }
              actions={(c) => <ContractActions act={act} row={c} />}
              columns={[
                { key: 'code', header: 'ID', value: (c) => c.code, cell: (c) => <span className="font-mono text-xs whitespace-nowrap">{c.code}</span> },
                { key: 'account', header: 'Account', value: (c) => w.accountName(c.accountId), cell: (c) => <span className="font-medium">{w.accountName(c.accountId)}</span> },
                { key: 'version', header: 'Version', align: 'right', value: (c) => c.version, cell: (c) => c.version, hide: 'xl' },
                { key: 'type', header: 'Type', value: (c) => CONTRACT_TYPE.map[c.type], cell: (c) => CONTRACT_TYPE.map[c.type], hide: 'xl' },
                { key: 'villa', header: 'Property', value: (c) => w.villaName(c.villaId), cell: (c) => w.villaName(c.villaId), hide: 'lg' },
                { key: 'from', header: 'Valid from', value: (c) => c.from, cell: (c) => fullDay(c.from), hide: 'xl' },
                { key: 'to', header: 'Valid until', value: (c) => c.to, cell: (c) => fullDay(c.to) },
                { key: 'commitment', header: 'Commitment', align: 'right', value: (c) => c.commitment, cell: (c) => count(c.commitment), hide: 'lg' },
                { key: 'actual', header: 'Came in', align: 'right', value: (c) => achievement(c, w.production).actual, cell: (c) => count(achievement(c, w.production).actual), hide: 'xl' },
                { key: 'pct', header: 'Achieved', align: 'right', value: pct, cell: (c) => <Meter value={pct(c)} label="Commitment achieved" /> },
                { key: 'status', header: 'Status', value: (c) => contractLabel(c, w.today), cell: (c) => <StatusPill tone={CONTRACT_TONE[contractLabel(c, w.today)] ?? 'neutral'}>{contractLabel(c, w.today)}</StatusPill> },
                { key: 'waits', header: 'Approval with', value: (c) => WAITS[c.status], cell: (c) => WAITS[c.status] ?? 'Nobody', hide: 'lg' },
                { key: 'pms', header: 'PMS sync', value: (c) => c.pms?.status ?? '', cell: (c) => <Tag tone={c.pms ? (c.pms.status === 'synced' ? 'success' : 'accent') : 'neutral'}>{c.pms ? (c.pms.status === 'synced' ? 'Synced' : 'Failed') : 'Pending'}</Tag>, hide: 'xl' },
                { key: 'renewal', header: 'Renewal due', value: (c) => addDays(c.to, -60), cell: (c) => (c.status === 'active' ? shortDay(addDays(c.to, -60)) : 'None'), hide: 'xl' },
              ]}
            />
            <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
              <ExpiryChart w={w} contracts={base} />
              <CommitmentChart w={w} contracts={base} />
            </div>
          </>
        )
      }}
    </SalesPage>
  )
}
