import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { CHARGED_LABEL, FEE_BASIS_LABEL, OWNER_STAY_PRICING_LABEL, SHORTFALL_LABEL, type ChargedExpenses, type ContractInput, type FeeBasis, type OwnerStayPricing, type Shortfall, type VillaOwner } from '@/domain/owner'
import { fullDay } from '@/lib/dates'
import { money } from '@/lib/format'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { fieldErrors } from '../../ui/fieldErrors'
import { Field } from '../../ui/Form'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'

const options = <T extends string>(labels: Record<T, string>) => (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }))

function ContractForm({ initial, id, villas, ownerList, onDone, onCancel }: { initial: ContractInput; id: string | null; villas: ReadonlyArray<{ id: string; name: string }>; ownerList: readonly VillaOwner[]; onDone: () => void; onCancel: () => void }) {
  const { owners } = useServices()
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (patch: Partial<ContractInput>) => setForm((f) => ({ ...f, ...patch }))
  const num = (key: keyof ContractInput) => ({ id: `ct-${key}`, inputMode: 'decimal' as const, value: String(form[key] ?? ''), onChange: (e: { target: { value: string } }) => set({ [key]: Number(e.target.value) || 0 }) })
  async function save(e: FormEvent) {
    e.preventDefault()
    try {
      await owners.saveContract(id, form)
      onDone()
    } catch (error) {
      setErrors(fieldErrors(error))
    }
  }
  return (
    <form onSubmit={(e) => void save(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Villa" htmlFor="ct-villa" error={errors.villaId ?? errors.form}>
        <Select id="ct-villa" className="w-full" value={form.villaId} options={[{ value: '', label: 'Pick a villa' }, ...villas.map((v) => ({ value: v.id, label: v.name }))]} onChange={(e) => set({ villaId: e.target.value })} />
      </Field>
      <Field label="Owner" htmlFor="ct-owner" error={errors.ownerId}>
        <Select id="ct-owner" className="w-full" value={form.ownerId} options={[{ value: '', label: 'Pick the owner' }, ...ownerList.map((o) => ({ value: o.id, label: o.name }))]} onChange={(e) => set({ ownerId: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Start" htmlFor="ct-start" error={errors.start}>
          <Input id="ct-start" type="date" value={form.start} onChange={(e) => set({ start: e.target.value })} />
        </Field>
        <Field label="End" htmlFor="ct-end" error={errors.end}>
          <Input id="ct-end" type="date" value={form.end} onChange={(e) => set({ end: e.target.value })} />
        </Field>
      </div>
      <Field label="Fee taken from" htmlFor="ct-basis">
        <Select id="ct-basis" className="w-full" value={form.feeBasis} options={options(FEE_BASIS_LABEL)} onChange={(e) => set({ feeBasis: e.target.value as FeeBasis })} />
      </Field>
      <Field label="Management fee, percent" htmlFor="ct-feePct" error={errors.feePct}>
        <Input {...num('feePct')} />
      </Field>
      <Field label="Fixed monthly fee" htmlFor="ct-fixedMonthlyFee" error={errors.fixedMonthlyFee}>
        <Input {...num('fixedMonthlyFee')} />
      </Field>
      <Field label="Costs charged to the owner" htmlFor="ct-charged">
        <Select id="ct-charged" className="w-full" value={form.charged} options={options(CHARGED_LABEL)} onChange={(e) => set({ charged: e.target.value as ChargedExpenses })} />
      </Field>
      <Field label="Maintenance threshold" htmlFor="ct-maintenanceThreshold" error={errors.maintenanceThreshold} hint="For maintenance contracts: entries from this amount">
        <Input {...num('maintenanceThreshold')} />
      </Field>
      <Field label="FF&E reserve, percent of revenue" htmlFor="ct-reservePct" error={errors.reservePct}>
        <Input {...num('reservePct')} />
      </Field>
      <Field label="Owner nights a year" htmlFor="ct-ownerNightsPerYear" error={errors.ownerNightsPerYear}>
        <Input {...num('ownerNightsPerYear')} />
      </Field>
      <Field label="Owner stays priced" htmlFor="ct-pricing">
        <Select id="ct-pricing" className="w-full" value={form.ownerStayPricing} options={options(OWNER_STAY_PRICING_LABEL)} onChange={(e) => set({ ownerStayPricing: e.target.value as OwnerStayPricing })} />
      </Field>
      <Field label="Owner stay price" htmlFor="ct-ownerStayPrice" error={errors.ownerStayPrice}>
        <Input {...num('ownerStayPrice')} />
      </Field>
      <Field label="Payout by day of the next month" htmlFor="ct-payoutDay" error={errors.payoutDay}>
        <Input {...num('payoutDay')} />
      </Field>
      <Field label="A month below zero" htmlFor="ct-shortfall">
        <Select id="ct-shortfall" className="w-full" value={form.shortfall} options={options(SHORTFALL_LABEL)} onChange={(e) => set({ shortfall: e.target.value as Shortfall })} />
      </Field>
      <div className="flex items-end gap-2 lg:col-span-2">
        <Button type="submit" variant="accent">Save contract</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}

/** One management contract: the fee, what the owner pays, the payout, and the form that changes it. */
export default function ManagementContractPage() {
  const { owners } = useServices()
  const { can } = useAccess()
  const resource = useResource('owners.overview', () => owners.overview())
  const bar = { fallback: '/villa-owners', label: 'Owners and contracts' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="contract" back={{ to: bar.fallback, label: 'Back to the contracts' }}>
      {(d) => {
        const c = d.contracts.find((x) => x.id === id)
        if (id && !c) return <><PageBar {...bar} /><Missing what="contract" /></>
        const initial: ContractInput = c ? { villaId: c.villaId, ownerId: c.ownerId, start: c.start, end: c.end, feeBasis: c.feeBasis, feePct: c.feePct, fixedMonthlyFee: c.fixedMonthlyFee, charged: c.charged, maintenanceThreshold: c.maintenanceThreshold, ownerNightsPerYear: c.ownerNightsPerYear, ownerStayPricing: c.ownerStayPricing, ownerStayPrice: c.ownerStayPrice, reservePct: c.reservePct, payoutDay: c.payoutDay, shortfall: c.shortfall, document: c.document } : { villaId: '', ownerId: '', start: d.today, end: `${Number(d.today.slice(0, 4)) + 3}${d.today.slice(4)}`, feeBasis: 'gop', feePct: 20, fixedMonthlyFee: 0, charged: 'operating', maintenanceThreshold: 0, ownerNightsPerYear: 21, ownerStayPricing: 'free', ownerStayPrice: 0, reservePct: 3, payoutDay: 10, shortfall: 'carry', document: null }
        return (
          <RecordPage
            {...bar}
            title={c && `${c.villa.name}, ${c.number}`}
            facts={c && [
              ['Owner', <Link key="owner" to={`/villa-owners/owners/${c.ownerId}`} className="text-accent-text hover:underline">{c.ownerName}</Link>],
              ['Term', `${fullDay(c.start)} to ${fullDay(c.end)}`],
              ['Management fee', `${c.feePct}% of ${FEE_BASIS_LABEL[c.feeBasis].toLowerCase()}`],
              ['Fixed monthly fee', c.fixedMonthlyFee ? money(c.fixedMonthlyFee) : 'None'],
              ['Charged to the owner', CHARGED_LABEL[c.charged]],
              ['FF&E reserve', `${c.reservePct}%`],
              ['Owner nights', `${c.nightsUsed} of ${c.ownerNightsPerYear} this year`],
              ['A month below zero', SHORTFALL_LABEL[c.shortfall]],
            ]}
          >
            {can('finance', 'post') && (
              <Card aria-labelledby="contract-form">
                <CardHeader id="contract-form" title={c ? 'Edit the contract' : 'New contract'} />
                <ContractForm id={id} initial={initial} villas={d.catalog.villas} ownerList={d.owners} onDone={() => saved({ title: c ? `Saved ${c.number}` : 'Added the contract' })} onCancel={back} />
              </Card>
            )}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
