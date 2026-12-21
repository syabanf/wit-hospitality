import { useState } from 'react'
import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { CHARGED_LABEL, FEE_BASIS_LABEL, OWNER_STAY_STATUS_LABEL } from '@/domain/owner'
import { shortDay } from '@/lib/dates'
import { money } from '@/lib/format'
import { useAccess } from '../../hooks/useAccess'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { EditIcon } from '../../ui/EditIcon'
import { Input, Select } from '../../ui/Field'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { useToast } from '../../ui/useToast'
import { OwnersTabs } from './OwnersTabs'

/** Investors, the contracts that hand their villas to the operator, and the owner stays they ask for. */
export default function VillaOwnersPage() {
  const { owners } = useServices()
  const { can } = useAccess()
  const toast = useToast()
  const data = useResource('owners.overview', () => owners.overview())
  const [picks, setPicks] = useState<Record<string, string>>({})
  const edit = can('finance', 'post')

  if (data.status === 'error' && !data.data) return <ErrorState error={data.error} onRetry={data.reload} />
  if (!data.data) return <CardSkeleton lines={8} />
  const d = data.data
  async function decide(id: string, approve: boolean) {
    try {
      const unitId = picks[id] ?? ''
      await owners.decideStay(id, approve ? { approve: true, unitId, note: '' } : { approve: false, note: picks[`note-${id}`] ?? '' })
      toast({ title: approve ? 'Owner stay approved and the unit blocked' : 'Owner stay declined' })
      data.reload()
    } catch (error) {
      toast({ tone: 'danger', title: 'Not done', description: error instanceof Error ? error.message : undefined })
    }
  }
  return (
    <div className="space-y-4">
      <OwnersTabs />
      <Card aria-labelledby="ow-title">
        <CardHeader id="ow-title" title="Villa owners" action={edit && <Link to="/villa-owners/owners/new" className={buttonStyles({ size: 'sm' })}><Plus aria-hidden className="size-4" /> Owner</Link>} />
        <ul className="divide-y divide-line">
          {d.owners.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <Link to={`/villa-owners/owners/${o.id}`} className="font-medium hover:underline">{o.name}</Link>
                <p className="text-xs text-muted">
                  {o.email} · {o.phone} · {o.bank.bank} {o.bank.accountNumber}
                  {o.npwp && ` · NPWP ${o.npwp}`}
                  {o.userId ? ' · has a portal login' : ''}
                </p>
              </div>
              {edit && <EditIcon to={`/villa-owners/owners/${o.id}`} name={o.name} />}
            </li>
          ))}
        </ul>
      </Card>

      <Card aria-labelledby="ct-title">
        <CardHeader id="ct-title" title="Management contracts" action={edit && <Link to="/villa-owners/contracts/new" className={buttonStyles({ size: 'sm' })}><Plus aria-hidden className="size-4" /> Contract</Link>} />
        {d.contracts.length === 0 ? (
          <EmptyState title="No contracts">Villas without a contract are the operator’s own.</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {d.contracts.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    <Link to={`/villa-owners/contracts/${c.id}`} className="hover:underline">{c.villa.name} · {c.ownerName}</Link> <span className="text-xs text-muted">{c.number}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {shortDay(c.start)} to {shortDay(c.end)} · {c.feePct}% of {FEE_BASIS_LABEL[c.feeBasis].toLowerCase()}
                    {c.fixedMonthlyFee ? ` plus ${money(c.fixedMonthlyFee)} a month` : ''} · {CHARGED_LABEL[c.charged].toLowerCase()} · reserve {c.reservePct}% · owner nights {c.nightsUsed} of {c.ownerNightsPerYear} · paid by the {c.payoutDay}th · {c.shortfall === 'topup' ? 'owner tops up a month below zero' : 'a month below zero carries forward'}
                  </p>
                </div>
                {edit && <EditIcon to={`/villa-owners/contracts/${c.id}`} name={c.number} />}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted">Saka and Tirta have no contract: they are the operator’s own villas.</p>
      </Card>

      <Card aria-labelledby="os-title">
        <CardHeader id="os-title" title="Owner stay requests" />
        {d.stays.length === 0 ? (
          <EmptyState title="No owner stays asked for" />
        ) : (
          <ul className="divide-y divide-line">
            {d.stays.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 py-3 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {r.number} · {r.villaName} · {shortDay(r.checkIn)} to {shortDay(r.checkOut)}
                    <StatusPill tone={r.status === 'pending' ? 'warning' : r.status === 'approved' ? 'success' : 'neutral'}>{OWNER_STAY_STATUS_LABEL[r.status]}</StatusPill>
                  </p>
                  <p className="text-xs text-muted">
                    {r.ownerName}, {r.guests} guests{r.note && ` · ${r.note}`}
                    {r.unitCode && ` · ${r.unitCode}`}
                    {r.decidedBy && ` · ${r.status} by ${r.decidedBy}${r.decisionNote ? `: ${r.decisionNote}` : ''}`}
                  </p>
                </div>
                {r.status === 'pending' && can('booking', 'approve') && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Select aria-label={`Unit for ${r.number}`} compact value={picks[r.id] ?? ''} options={[{ value: '', label: 'Pick a unit' }, ...d.catalog.units.filter((u) => u.villaId === r.villaId).map((u) => ({ value: u.id, label: u.code }))]} onChange={(e) => setPicks((p) => ({ ...p, [r.id]: e.target.value }))} />
                    <Button size="sm" variant="accent" disabled={!picks[r.id]} onClick={() => void decide(r.id, true)}>Approve</Button>
                    <Input className="h-8 w-40" aria-label={`Reason to decline ${r.number}`} placeholder="Reason to decline" value={picks[`note-${r.id}`] ?? ''} onChange={(e) => setPicks((p) => ({ ...p, [`note-${r.id}`]: e.target.value }))} />
                    <Button size="sm" variant="soft" onClick={() => void decide(r.id, false)}>Decline</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
