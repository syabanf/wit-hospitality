import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Plus, Trash2 } from 'lucide-react'
import type { SalesWorkspace } from '@/application/sales'
import { CONTRACT_TYPE, RATE_SEASON, type RateLine, type SalesContract, type SalesContractType } from '@/domain/sales/model'
import { addDays } from '@/lib/dates'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { PageBar } from '../../ui/PageBar'
import { Missing } from '../../ui/States'
import type { FormField, FormValues } from './formValues'
import { CommandForm, NotYours, SalesPage } from './kit'
import { accountOptions, options, roomTypeOptions, villaOptions, type SalesAct } from './useSales'

/** S21, the draft: dates, commitment, rate lines, terms and the price justification the approvers read. */
export default function ContractFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  return (
    <SalesPage>
      {(w, act) => {
        const c = id ? w.contracts.find((x) => x.id === id) : undefined
        return (
          <>
            <PageBar fallback={id ? `/sales/contracts/${id}` : '/sales/contracts'} label={id ? 'Contract' : 'Contracts'} />
            {id && !c ? <Missing what="contract" /> : !w.may('createContract') ? <NotYours action="drafts contracts" /> : <ContractForm w={w} act={act} c={c} dealId={params.get('deal') ?? ''} />}
          </>
        )
      }}
    </SalesPage>
  )
}

function ContractForm({ w, act, c, dealId }: { w: SalesWorkspace; act: SalesAct; c: SalesContract | undefined; dealId: string }) {
  const navigate = useNavigate()
  const deal = w.opportunities.find((o) => o.id === dealId)
  const [villaId, setVilla] = useState(c?.villaId ?? deal?.villaId ?? w.catalog.villas[0]?.id ?? '')
  const rooms = roomTypeOptions(w, villaId)
  const [lines, setLines] = useState<RateLine[]>(c?.lines ?? [{ roomType: rooms[0]?.value ?? '', season: 'low', rate: deal?.terms?.rate ?? 0, allotment: 0 }])
  const [blackouts, setBlackouts] = useState<SalesContract['blackouts']>(c?.blackouts ?? [])
  const patch = (i: number, change: Partial<RateLine>) => setLines(lines.map((l, n) => (n === i ? { ...l, ...change } : l)))

  const fields: FormField[] = [
    { name: 'accountId', label: 'Account', type: 'select', options: accountOptions(w), value: c?.accountId ?? deal?.accountId },
    { name: 'villaId', label: 'Property', type: 'select', options: villaOptions(w), value: villaId },
    { name: 'type', label: 'Contract type', type: 'select', options: options(CONTRACT_TYPE.map), value: c?.type ?? (deal?.type === 'ta_rate' ? 'ta_net' : deal?.type === 'government' ? 'government' : 'corporate') },
    { name: 'commitment', label: 'Room nights committed', type: 'number', value: c?.commitment },
    { name: 'from', label: 'Valid from', type: 'date', value: c?.from ?? addDays(w.today, 14) },
    { name: 'to', label: 'Valid until', type: 'date', value: c?.to ?? addDays(w.today, 378) },
    { name: 'releaseDays', label: 'Release days', type: 'number', value: c?.releaseDays ?? 7, hint: 'Unsold allotment comes back this many days ahead.' },
    { name: 'blackout', label: 'Blackout note', value: c?.blackout, hint: 'The dates go in the list below.' },
    { name: 'cancellation', label: 'Cancellation terms', type: 'textarea', value: c?.cancellation },
    { name: 'payment', label: 'Payment terms', type: 'textarea', value: c?.payment ?? deal?.terms?.payment },
    { name: 'justification', label: 'Price justification', type: 'textarea', value: c?.justification, hint: 'The DOS and the GM read this. Write why the rate makes sense.' },
  ]
  const read = (v: FormValues) => ({ accountId: v.text('accountId'), opportunityId: c?.opportunityId ?? deal?.id ?? null, villaId: v.text('villaId'), type: v.pick<SalesContractType>('type'), from: v.text('from'), to: v.text('to'), commitment: v.num('commitment'), lines, releaseDays: v.num('releaseDays') || 0, blackout: v.text('blackout'), blackouts, cancellation: v.text('cancellation'), payment: v.text('payment'), justification: v.text('justification') })
  const shared = { act, fields, submit: 'Save draft', done: 'Draft saved', onDone: (r: { id: string }) => navigate(`/sales/contracts/${r.id}`, { replace: true }) }
  const editor = (
    <>
    <fieldset className="space-y-3 rounded-panel bg-raised p-4">
      <legend className="sr-only">Rate lines</legend>
      <p className="text-sm font-medium">Rate lines</p>
      {lines.map((l, i) => (
        <div key={i} className="grid grid-cols-2 items-end gap-2 lg:grid-cols-[1.4fr_1fr_1.2fr_1fr_auto]">
          <Select aria-label={`Room type, line ${i + 1}`} className="col-span-2 w-full lg:col-span-1" value={l.roomType} options={[{ value: '', label: 'Room type' }, ...rooms]} onChange={(e) => patch(i, { roomType: e.target.value })} />
          <Select aria-label={`Season, line ${i + 1}`} className="w-full" value={l.season} options={options(RATE_SEASON.map)} onChange={(e) => patch(i, { season: e.target.value as RateLine['season'] })} />
          <Input aria-label={`Rate a night, line ${i + 1}`} type="number" min={0} placeholder="Rate a night" value={l.rate || ''} onChange={(e) => patch(i, { rate: Number(e.target.value) })} />
          <Input aria-label={`Allotment, line ${i + 1}`} type="number" min={0} placeholder="Allotment" value={l.allotment || ''} onChange={(e) => patch(i, { allotment: Number(e.target.value) })} />
          <Button size="icon" variant="ghost" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, n) => n !== i))}>
            <Trash2 aria-hidden className="size-4" />
          </Button>
        </div>
      ))}
      <Button size="sm" variant="card" onClick={() => setLines([...lines, { roomType: '', season: 'high', rate: 0, allotment: 0 }])}>
        <Plus aria-hidden className="size-4" /> Add line
      </Button>
    </fieldset>
    <fieldset className="space-y-3 rounded-panel bg-raised p-4">
      <legend className="sr-only">Blackout dates</legend>
      <p className="text-sm font-medium">Blackout dates</p>
      <p className="text-xs text-muted">Nights this rate does not sell, inside the contract dates.</p>
      {blackouts.map((b, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
          {(['from', 'to'] as const).map((side) => (
            <Input key={side} aria-label={`Blackout ${side === 'from' ? 'start' : 'end'}, line ${i + 1}`} type="date" value={b[side]} onChange={(e) => setBlackouts(blackouts.map((x, n) => (n === i ? { ...x, [side]: e.target.value } : x)))} />
          ))}
          <Button size="icon" variant="ghost" aria-label={`Remove blackout ${i + 1}`} onClick={() => setBlackouts(blackouts.filter((_, n) => n !== i))}>
            <Trash2 aria-hidden className="size-4" />
          </Button>
        </div>
      ))}
      <Button size="sm" variant="card" onClick={() => setBlackouts([...blackouts, { from: '', to: '' }])}>
        <Plus aria-hidden className="size-4" /> Add dates
      </Button>
    </fieldset>
    </>
  )
  function onPick(name: string, value: string) {
    if (name !== 'villaId') return
    setVilla(value)
    // Room types belong to a property: a line keeps its rate and waits for a new type.
    setLines(lines.map((l) => ({ ...l, roomType: '' })))
  }
  return (
    <Card onChange={(e) => { const t = e.target as unknown as HTMLSelectElement; onPick(t.name, t.value) }}>
      {c ? (
        <CommandForm {...shared} command="editContract" input={(v) => ({ id: c.id, ...read(v) })}>{editor}</CommandForm>
      ) : (
        <CommandForm {...shared} command="createContract" input={read}>{editor}</CommandForm>
      )}
    </Card>
  )
}
