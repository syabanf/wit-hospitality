import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { METER_KIND_LABEL, METER_KINDS, METER_PAYER_LABEL, METER_PAYERS, METER_UNIT_OF, READING_PURPOSE_LABEL, type Meter, type MeterKind, type MeterPayer } from '@/domain/utilities'
import type { Unit, Villa } from '@/domain/property'
import { fullDay, shortDay } from '@/lib/dates'
import { money } from '@/lib/format'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { Input, Select } from '../../ui/Field'
import { Field } from '../../ui/Form'
import { fieldErrors } from '../../ui/fieldErrors'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { Switch } from '../../ui/Switch'
import { billedLine } from './links'

function MeterForm({ initial, villas, units, onDone, onCancel }: { initial: Meter | null; villas: readonly Villa[]; units: readonly Unit[]; onDone: (m: Meter) => void; onCancel: () => void }) {
  const { villaOps } = useServices()
  const [villaId, setVillaId] = useState(initial?.villaId ?? villas[0]?.id ?? '')
  const [kind, setKind] = useState<MeterKind>(initial?.kind ?? 'electricity')
  const [active, setActive] = useState(initial?.active ?? true)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setSaving(true)
    setErrors({})
    try {
      const unitId = String(f.get('unitId') ?? '')
      onDone(await villaOps.saveMeter(initial?.id ?? null, { villaId, unitId: unitId || null, kind, number: String(f.get('number')), unit: METER_UNIT_OF[kind], tariff: Number(f.get('tariff')), payer: f.get('payer') as MeterPayer, active }))
    } catch (error) {
      setErrors(fieldErrors(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label={initial ? `Edit ${initial.number}` : 'Add a meter'}>
      <Field label="Villa" htmlFor="meter-villa" error={errors.villaId}>
        <Select id="meter-villa" className="w-full" value={villaId} disabled={!!initial} options={villas.map((v) => ({ value: v.id, label: v.name }))} onChange={(e) => setVillaId(e.target.value)} />
      </Field>
      <Field label="Serves" htmlFor="meter-unit" error={errors.unitId}>
        <Select id="meter-unit" name="unitId" className="w-full" defaultValue={initial?.unitId ?? ''} options={[{ value: '', label: 'The whole villa' }, ...units.filter((u) => u.villaId === villaId).map((u) => ({ value: u.id, label: u.code }))]} />
      </Field>
      <Field label="Kind" htmlFor="meter-kind" error={errors.kind ?? errors.unit}>
        <Select id="meter-kind" className="w-full" value={kind} options={METER_KINDS.map((k) => ({ value: k, label: `${METER_KIND_LABEL[k]}, ${METER_UNIT_OF[k]}` }))} onChange={(e) => setKind(e.target.value as MeterKind)} />
      </Field>
      <Field label="Meter number" htmlFor="meter-number" error={errors.number ?? errors.form}>
        <Input id="meter-number" name="number" defaultValue={initial?.number} placeholder="PLN-KR-04" required />
      </Field>
      <Field label={`Tariff per ${METER_UNIT_OF[kind]}`} htmlFor="meter-tariff" error={errors.tariff}>
        <Input id="meter-tariff" name="tariff" type="number" min={0} defaultValue={initial?.tariff ?? 0} required />
      </Field>
      <Field label="Who pays" htmlFor="meter-payer" error={errors.payer}>
        <Select id="meter-payer" name="payer" className="w-full" defaultValue={initial?.payer ?? 'operator'} options={METER_PAYERS.map((p) => ({ value: p, label: METER_PAYER_LABEL[p] }))} />
      </Field>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <Switch checked={active} onChange={setActive} label="In use" />
        <span className="mr-auto text-sm">In use</span>
        <Button type="submit" variant="accent" loading={saving}>
          {initial ? 'Save meter' : 'Add meter'}
        </Button>
        <Button variant="soft" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

/** One meter: what it serves, every reading, and the form that changes it. */
export default function MeterPage() {
  const { villaOps } = useServices()
  const resource = useResource('villaOps.utilities', () => villaOps.utilities())
  const bar = { fallback: '/maintenance/utilities', label: 'Utilities' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="meter" back={{ to: bar.fallback, label: 'Back to utilities' }}>
      {(d) => {
        const m = d.meters.find((x) => x.id === id)
        if (id && !m) return <><PageBar {...bar} /><Missing what="meter" /></>
        const readings = d.readings.filter((r) => r.meterId === id)
        return (
          <RecordPage
            {...bar}
            title={m?.number}
            tag={m && <StatusPill tone={m.active ? 'success' : 'neutral'}>{m.active ? 'In use' : 'Out of use'}</StatusPill>}
            facts={m && [
              ['Kind', METER_KIND_LABEL[m.kind]],
              ['Serves', m.unitCode ? `${m.villaName}, ${m.unitCode}` : m.villaName],
              ['Tariff', `${money(m.tariff)} / ${m.unit}`],
              ['Who pays', METER_PAYER_LABEL[m.payer]],
              ['Last reading', m.last ? `${m.last.value} ${m.unit}, ${fullDay(m.last.on)}` : 'Never read'],
            ]}
          >
            {(m ? d.can.edit : d.can.create) && (
              <Card aria-label={m ? `Edit ${m.number}` : 'Add a meter'}>
                <CardHeader title={m ? 'Edit the meter' : 'Add a meter'} />
                <MeterForm initial={m ?? null} villas={d.villas} units={d.units} onDone={(x) => saved({ title: m ? `Saved ${x.number}` : `Added ${x.number}` })} onCancel={back} />
              </Card>
            )}
            {m && (
              <Card aria-labelledby="meter-readings">
                <CardHeader id="meter-readings" title="Readings" />
                {readings.length === 0 ? <p className="text-sm text-muted">Never read.</p> : (
                  <DataTable
                    label="Readings"
                    rows={readings}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: 'on', header: 'Date', cell: (r) => shortDay(r.on) },
                      { key: 'for', header: 'For', cell: (r) => <>{READING_PURPOSE_LABEL[r.purpose]}{r.bookingId && <>, <Link to={`/bookings/${r.bookingId}`} className="text-accent-text hover:underline">{r.bookingCode ?? 'the stay'}</Link></>}{r.replacement ? ', new meter' : ''}</> },
                      { key: 'value', header: 'Value', align: 'right', cell: (r) => r.value.toLocaleString('en-US') },
                      { key: 'used', header: 'Used', align: 'right', cell: (r) => `${r.consumption.toLocaleString('en-US')} ${r.unit}` },
                      { key: 'billed', header: 'Billed', align: 'right', cell: (r) => billedLine(r) },
                    ]}
                  />
                )}
              </Card>
            )}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
