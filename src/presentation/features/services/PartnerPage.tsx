import { useState } from 'react'
import { Link } from 'react-router'
import { MENU_CATEGORY_LABEL, PARTNER_KIND_LABEL, PARTNER_KINDS, type PartnerInput, type PartnerKind } from '@/domain/serviceOrder'
import { money } from '@/lib/format'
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
import type { ToastInput } from '../../ui/useToast'

function PartnerForm({ initial, id, onSaved }: { initial: PartnerInput; id: string | null; onSaved: (note: ToastInput) => void }) {
  const { orders } = useServices()
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try {
      await orders.savePartner(id, form)
      onSaved({ title: `Saved ${form.name}` })
    } catch (error) {
      setErrors(fieldErrors(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label="Name" htmlFor="pt-name" error={errors.name}>
        <Input id="pt-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </Field>
      <Field label="Provides" htmlFor="pt-kind">
        <Select id="pt-kind" value={form.kind} options={PARTNER_KINDS.map((k) => ({ value: k, label: PARTNER_KIND_LABEL[k] }))} onChange={(e) => setForm({ ...form, kind: e.target.value as PartnerKind })} />
      </Field>
      <Field label="Contact" htmlFor="pt-contact">
        <Input id="pt-contact" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
      </Field>
      <Field label="Phone" htmlFor="pt-phone" error={errors.phone}>
        <Input id="pt-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      </Field>
      <Button variant="solid" size="sm" className="justify-self-start" loading={busy} onClick={() => void save()}>
        Save partner
      </Button>
    </div>
  )
}

/** One service partner: contact, what the villa owes, the items it delivers, and the form that changes it. */
export default function PartnerPage() {
  const { orders } = useServices()
  const resource = useResource('orders.menu', () => orders.menu())
  const bar = { fallback: '/services/catalog', label: 'Menu' }
  const { id, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="partner" back={{ to: bar.fallback, label: 'Back to the menu' }}>
      {(d) => {
        const p = d.partners.find((x) => x.id === id)
        if (id && !p) return <><PageBar {...bar} /><Missing what="partner" /></>
        const items = d.items.filter((i) => i.partnerId === id)
        return (
          <RecordPage
            {...bar}
            title={p?.name}
            facts={p && [
              ['Provides', PARTNER_KIND_LABEL[p.kind]],
              ['Contact', p.contact || 'Not noted'],
              ['Phone', p.phone || 'Not noted'],
              ...(p.owed === null ? [] : [['Owed', <Link key="owed" to="/reports/partner-balances" className="text-accent-text hover:underline">{money(p.owed)}</Link>] as const]),
            ]}
          >
            {d.canEdit && (
              <Card aria-labelledby="partner-form">
                <CardHeader id="partner-form" title={p ? 'Edit the partner' : 'New partner'} />
                <PartnerForm id={id} initial={p ? { name: p.name, kind: p.kind, contact: p.contact, phone: p.phone, active: p.active } : { name: '', kind: 'spa', contact: '', phone: '', active: true }} onSaved={saved} />
              </Card>
            )}
            {p && (
              <Card aria-labelledby="partner-items">
                <CardHeader id="partner-items" title="Items" />
                {items.length === 0 ? <p className="text-sm text-muted">No menu item names this partner.</p> : (
                  <ul className="divide-y divide-line text-sm">
                    {items.map((i) => (
                      <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                        <Link to={`/services/catalog/${i.id}`} className="min-w-0 font-medium hover:underline">{i.name}<span className="block text-xs font-normal text-muted">{i.villaName}, {MENU_CATEGORY_LABEL[i.category].toLowerCase()}</span></Link>
                        <span className="shrink-0 tabular">{money(i.price)}</span>
                      </li>
                    ))}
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
