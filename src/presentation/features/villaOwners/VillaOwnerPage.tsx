import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import type { VillaOwner, VillaOwnerInput } from '@/domain/owner'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { fieldErrors } from '../../ui/fieldErrors'
import { Field } from '../../ui/Form'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'

const EMPTY_OWNER: VillaOwnerInput = { name: '', email: '', phone: '', bank: { bank: '', accountName: '', accountNumber: '' }, npwp: '', userId: null }

function OwnerForm({ owner, onDone, onCancel }: { owner?: VillaOwner; onDone: () => void; onCancel: () => void }) {
  const { owners } = useServices()
  const [form, setForm] = useState<VillaOwnerInput>(owner ?? EMPTY_OWNER)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (patch: Partial<VillaOwnerInput>) => setForm((f) => ({ ...f, ...patch }))
  const bank = (patch: Partial<VillaOwnerInput['bank']>) => setForm((f) => ({ ...f, bank: { ...f.bank, ...patch } }))
  async function save(e: FormEvent) {
    e.preventDefault()
    try {
      await owners.saveOwner(owner?.id ?? null, form)
      onDone()
    } catch (error) {
      setErrors(fieldErrors(error))
    }
  }
  return (
    <form onSubmit={(e) => void save(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label="Name" htmlFor="ow-name" error={errors.name ?? errors.form}>
        <Input id="ow-name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Field label="Email" htmlFor="ow-email" error={errors.email}>
        <Input id="ow-email" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
      </Field>
      <Field label="Phone" htmlFor="ow-phone">
        <Input id="ow-phone" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
      </Field>
      <Field label="NPWP (optional)" htmlFor="ow-npwp">
        <Input id="ow-npwp" value={form.npwp} onChange={(e) => set({ npwp: e.target.value })} />
      </Field>
      <Field label="Bank" htmlFor="ow-bank">
        <Input id="ow-bank" value={form.bank.bank} onChange={(e) => bank({ bank: e.target.value })} />
      </Field>
      <Field label="Account number" htmlFor="ow-acc" error={errors.bank}>
        <Input id="ow-acc" value={form.bank.accountNumber} onChange={(e) => bank({ accountNumber: e.target.value })} />
      </Field>
      <Field label="Account name" htmlFor="ow-accname">
        <Input id="ow-accname" value={form.bank.accountName} onChange={(e) => bank({ accountName: e.target.value })} />
      </Field>
      <div className="flex items-end gap-2">
        <Button type="submit" variant="accent">Save owner</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}

/** One villa owner: contact, bank, contracts, and the form that changes them. */
export default function VillaOwnerPage() {
  const { owners } = useServices()
  const { can } = useAccess()
  const resource = useResource('owners.overview', () => owners.overview())
  const bar = { fallback: '/villa-owners', label: 'Owners and contracts' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="owner" back={{ to: bar.fallback, label: 'Back to the owners' }}>
      {(d) => {
        const o = d.owners.find((x) => x.id === id)
        if (id && !o) return <><PageBar {...bar} /><Missing what="owner" /></>
        const contracts = d.contracts.filter((c) => c.ownerId === id)
        return (
          <RecordPage
            {...bar}
            title={o?.name}
            facts={o && [
              ['Email', <span key="email" className="break-all">{o.email}</span>],
              ['Phone', o.phone || 'Not noted'],
              ['Bank', `${o.bank.bank} ${o.bank.accountNumber}`],
              ['Account name', o.bank.accountName],
              ['NPWP', o.npwp || 'Not noted'],
              ['Owner portal', o.userId ? 'Has a login' : 'No login'],
            ]}
          >
            {can('finance', 'post') && (
              <Card aria-labelledby="owner-form">
                <CardHeader id="owner-form" title={o ? 'Edit the owner' : 'New owner'} />
                <OwnerForm owner={o} onDone={() => saved({ title: o ? `Saved ${o.name}` : 'Added the owner' })} onCancel={back} />
              </Card>
            )}
            {o && (
              <Card aria-labelledby="owner-contracts">
                <CardHeader id="owner-contracts" title="Management contracts" />
                {contracts.length === 0 ? <p className="text-sm text-muted">No contract yet.</p> : (
                  <ul className="divide-y divide-line text-sm">
                    {contracts.map((c) => <li key={c.id} className="py-2.5"><Link to={`/villa-owners/contracts/${c.id}`} className="font-medium hover:underline">{c.villa.name}, {c.number}</Link></li>)}
                  </ul>
                )}
              </Card>
            )}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
