import { useState } from 'react'
import { useSearchParams } from 'react-router'
import type { MenuItemView } from '@/application/views'
import type { Attachment } from '@/domain/attachment'
import { hoursLabel, leadLabel, MENU_CATEGORIES, MENU_CATEGORY_LABEL, PRICE_UNIT_LABEL, PRICE_UNITS, type MenuCategory, type MenuItemInput, type PriceUnit, type ServicePartner } from '@/domain/serviceOrder'
import { money } from '@/lib/format'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { fieldErrors } from '../../ui/fieldErrors'
import { Field, Textarea } from '../../ui/Form'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { Switch } from '../../ui/Switch'
import { useToast, type ToastInput } from '../../ui/useToast'
import { AttachmentPicker } from '../shared/Attachments'
import { toClock, toMinutes } from './clock'

const blankItem = (villaId: string): MenuItemInput => ({ villaId, category: 'food', name: '', description: '', photo: null, price: 0, unit: 'item', availableFrom: 8 * 60, availableTo: 22 * 60, leadMinutes: 30, active: true, partnerId: null, costPrice: 0, villaOnRequest: false })

function ItemForm({ initial, id, villas, partners, onSaved, onCancel }: { initial: MenuItemInput; id: string | null; villas: ReadonlyArray<{ id: string; name: string }>; partners: readonly ServicePartner[]; onSaved: (note: ToastInput) => void; onCancel: () => void }) {
  const { orders } = useServices()
  const toast = useToast()
  const [form, setForm] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = <K extends keyof MenuItemInput>(key: K, value: MenuItemInput[K]) => setForm((f) => ({ ...f, [key]: value }))

  async function save() {
    setBusy(true)
    setErrors({})
    try {
      const saved = await orders.saveItem(id, form)
      onSaved({ title: id ? `Saved ${saved.name}` : `Added ${saved.name}`, description: `${money(saved.price)} ${PRICE_UNIT_LABEL[saved.unit]}` })
    } catch (error) {
      const e = fieldErrors(error)
      setErrors(e)
      toast({ tone: 'danger', title: 'Could not save the item', description: Object.values(e)[0] })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Villa" htmlFor="mi-villa" error={errors.villaId}>
        <Select id="mi-villa" value={form.villaId} options={villas.map((v) => ({ value: v.id, label: v.name }))} onChange={(e) => set('villaId', e.target.value)} />
      </Field>
      <Field label="Category" htmlFor="mi-cat" error={errors.category}>
        <Select id="mi-cat" value={form.category} options={MENU_CATEGORIES.map((c) => ({ value: c, label: MENU_CATEGORY_LABEL[c] }))} onChange={(e) => set('category', e.target.value as MenuCategory)} />
      </Field>
      <Field label="Name" htmlFor="mi-name" error={errors.name} className="sm:col-span-2">
        <Input id="mi-name" value={form.name} onChange={(e) => set('name', e.target.value)} />
      </Field>
      <Field label="Description" htmlFor="mi-desc" className="sm:col-span-2 lg:col-span-4">
        <Textarea id="mi-desc" rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} />
      </Field>
      <Field label="Price" htmlFor="mi-price" error={errors.price}>
        <Input id="mi-price" type="number" min={0} step={1000} inputMode="numeric" value={form.price || ''} onChange={(e) => set('price', Number(e.target.value) || 0)} />
      </Field>
      <Field label="Priced" htmlFor="mi-unit" error={errors.unit}>
        <Select id="mi-unit" value={form.unit} options={PRICE_UNITS.map((u) => ({ value: u, label: PRICE_UNIT_LABEL[u] }))} onChange={(e) => set('unit', e.target.value as PriceUnit)} />
      </Field>
      <Field label="Served from" htmlFor="mi-from" error={errors.availableFrom}>
        <Input id="mi-from" type="time" value={toClock(form.availableFrom)} onChange={(e) => set('availableFrom', toMinutes(e.target.value))} />
      </Field>
      <Field label="Until" htmlFor="mi-to" error={errors.availableTo}>
        <Input id="mi-to" type="time" value={toClock(form.availableTo)} onChange={(e) => set('availableTo', toMinutes(e.target.value))} />
      </Field>
      <Field label="Notice, minutes" htmlFor="mi-lead" error={errors.leadMinutes}>
        <Input id="mi-lead" type="number" min={0} step={15} inputMode="numeric" value={form.leadMinutes} onChange={(e) => set('leadMinutes', Number(e.target.value) || 0)} />
      </Field>
      <Field label="Delivered by" htmlFor="mi-partner" error={errors.partnerId}>
        <Select id="mi-partner" value={form.partnerId ?? ''} options={[{ value: '', label: 'Our own team' }, ...partners.map((p) => ({ value: p.id, label: p.name }))]} onChange={(e) => set('partnerId', e.target.value || null)} />
      </Field>
      <Field label="Partner bills per unit" htmlFor="mi-cost" error={errors.costPrice} hint="What the villa pays the partner">
        <Input id="mi-cost" type="number" min={0} step={1000} inputMode="numeric" value={form.costPrice || ''} disabled={!form.partnerId} onChange={(e) => set('costPrice', Number(e.target.value) || 0)} />
      </Field>
      <div className="flex items-center justify-between gap-3 self-end text-sm">
        On the menu
        <Switch label="On the menu" checked={form.active} onChange={(v) => set('active', v)} />
      </div>
      <div className="flex items-center justify-between gap-3 self-end text-sm" title="Villa stays may order it outside its hours; room stays keep them">
        Villas any time on request
        <Switch label="Villas any time on request" checked={form.villaOnRequest} onChange={(v) => set('villaOnRequest', v)} />
      </div>
      <Field label="Photo" htmlFor="mi-photo" className="sm:col-span-2 lg:col-span-4">
        <AttachmentPicker id="mi-photo" value={form.photo ? [form.photo] : []} onChange={(files: readonly Attachment[]) => set('photo', files.at(-1) ?? null)} hint="One photo, shown on the guest’s menu" />
      </Field>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <Button variant="accent" loading={busy} onClick={() => void save()}>
          Save item
        </Button>
        <Button variant="soft" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

const inputOf = ({ id: _id, villaName: _v, partner: _p, margin: _m, ...input }: MenuItemView): MenuItemInput => input

/** One menu item: price, hours, who delivers it, and the form that changes it. */
export default function MenuItemPage() {
  const { orders } = useServices()
  const [params] = useSearchParams()
  const resource = useResource('orders.menu', () => orders.menu())
  const bar = { fallback: '/services/catalog', label: 'Menu' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="menu item" back={{ to: bar.fallback, label: 'Back to the menu' }}>
      {(d) => {
        const i = d.items.find((x) => x.id === id)
        if (id && !i) return <><PageBar {...bar} /><Missing what="menu item" /></>
        return (
          <RecordPage
            {...bar}
            title={i?.name}
            tag={i && <StatusPill tone={i.active ? 'success' : 'neutral'}>{i.active ? 'On the menu' : 'Off'}</StatusPill>}
            facts={i && [
              ['Villa', i.villaName],
              ['Category', MENU_CATEGORY_LABEL[i.category]],
              ['Price', `${money(i.price)} ${PRICE_UNIT_LABEL[i.unit]}`],
              ['Margin', money(i.margin)],
              ['Served', hoursLabel(i)],
              ['Notice', leadLabel(i.leadMinutes)],
              ['Delivered by', i.partner?.name ?? 'Our team'],
              ['Description', i.description || 'None'],
            ]}
          >
            {d.canEdit && (
              <Card aria-labelledby="menu-item-form">
                <CardHeader id="menu-item-form" title={i ? 'Edit the item' : 'New menu item'} />
                <ItemForm id={id} initial={i ? inputOf(i) : blankItem(params.get('villa') ?? d.catalog.villas[0]?.id ?? '')} villas={d.catalog.villas} partners={d.partners} onCancel={back} onSaved={saved} />
              </Card>
            )}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
