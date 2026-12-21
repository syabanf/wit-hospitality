import { useParams } from 'react-router'
import { Printer } from 'lucide-react'
import { DEAL_TYPE, SEGMENT } from '@/domain/sales/model'
import { proposalBlocker } from '@/domain/sales/rules'
import { addDays, fullDay } from '@/lib/dates'
import { count, money, plural } from '@/lib/format'
import { BrandMark } from '../../ui/BrandMark'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { FactGrid } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { EmptyState } from '../../ui/States'
import { Missing, SalesPage } from './kit'

/** S12: the proposal as a sheet to print or save as PDF; the sender attaches that file to the deal. */
export default function ProposalPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w) => {
        const o = w.opportunities.find((x) => x.id === id)
        const back = `/sales/pipeline/${id}?tab=proposal`
        if (!o) return <><PageBar fallback="/sales/pipeline" label="Pipeline" /><Missing what="deal" /></>
        const blocked = proposalBlocker(o, w.groups)
        const account = w.accounts.find((a) => a.id === o.accountId)
        const contact = account?.contacts[0]
        const last = o.proposals.at(-1)
        return (
          <>
            <div className="print:hidden">
              <PageBar fallback={back} label="Proposal" actions={!blocked && <Button variant="accent" onClick={() => window.print()}><Printer aria-hidden className="size-4" /> Print or save PDF</Button>} />
            </div>
            {blocked ? <EmptyState title="Not ready to send">{blocked}</EmptyState> : (
              <Card className="mx-auto max-w-3xl space-y-6 p-8 print:shadow-none">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <BrandMark />
                    <h1 className="mt-4 text-2xl font-semibold tracking-tight">Proposal: {o.name}</h1>
                    <p className="text-sm text-muted">{o.code}, version {last && last.value === o.value ? last.version : o.proposals.length + 1}. {fullDay(w.today)}</p>
                  </div>
                  <p className="text-right text-sm">{w.villaName(o.villaId)}</p>
                </div>
                <div className="text-sm">
                  <p className="font-medium">{account?.name}</p>
                  {contact && <p>{contact.name}, {contact.position}</p>}
                  <p className="text-muted">{account && `${SEGMENT.map[account.segment]}, ${account.city}`}</p>
                </div>
                <FactGrid className="grid-cols-2" facts={[['Event', DEAL_TYPE.map[o.type]], ['Dates', `${fullDay(o.from)} to ${fullDay(o.to)}`], ['Rooms a night', o.rooms ? plural(o.rooms, 'room') : 'None'], ['People', o.pax ? count(o.pax) : 'None'], ['Rate a night', o.terms ? money(o.terms.rate) : 'As quoted'], ['Includes', o.terms?.inclusions || 'To be agreed'], ['Payment', o.terms?.payment || `${w.settings.depositPct}% deposit, the rest before arrival`], ['Discount', o.discount?.status === 'approved' ? `${o.discount.pct}%` : 'None']]} />
                <div className="rounded-panel bg-raised p-5">
                  <p className="text-sm text-muted">Total offer</p>
                  <p className="text-3xl font-semibold tabular">{money(o.value)}</p>
                </div>
                <p className="text-sm">This offer is open until {fullDay(o.optionDate ?? addDays(w.today, 14))} and depends on availability when you confirm.</p>
                <div className="border-t border-line pt-4 text-sm">
                  <p className="font-medium">{w.seatName(o.ownerId)}</p>
                  <p className="text-muted">Sales, {w.villaName(o.villaId)}</p>
                </div>
              </Card>
            )}
          </>
        )
      }}
    </SalesPage>
  )
}
