import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Gauge, Plus, Search } from 'lucide-react'
import { METER_KIND_LABEL, METER_KINDS, METER_PAYER_LABEL, METER_PAYERS, METER_UNIT_OF, READING_PURPOSE_LABEL, type MeterKind } from '@/domain/utilities'
import { shortDay, shortMonth } from '@/lib/dates'
import { money } from '@/lib/format'
import { ColumnChart } from '../../charts/ColumnChart'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { useSubPage } from '../../hooks/useSubPage'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { EditIcon } from '../../ui/EditIcon'
import { Input, Select } from '../../ui/Field'
import { ListTable } from '../../ui/ListTable'
import { PageBar } from '../../ui/PageBar'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { StatTile } from '../../ui/StatTile'
import { TableToolbar } from '../../ui/TableToolbar'
import { Tabs } from '../../ui/Tabs'
import { useToast } from '../../ui/useToast'
import { billedLine, meterPath } from './links'
import { ReadingForm } from './ReadingForm'

type Data = Awaited<ReturnType<ReturnType<typeof useServices>['villaOps']['utilities']>>

function LongStayCard({ d, onSaved }: { d: Data; onSaved: () => void }) {
  const { villaOps } = useServices()
  const toast = useToast()
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(d.settings.map((s) => [s.villa.id, String(s.longStayNights)])))
  async function save(villaId: string, name: string) {
    try {
      const saved = await villaOps.saveUtilitySettings(villaId, Number(values[villaId]))
      toast({ title: `Saved ${name}`, description: `Meters read on stays of ${saved.longStayNights} nights or more` })
      onSaved()
    } catch (error) {
      toast({ tone: 'danger', title: 'Could not save the setting', description: error instanceof Error ? error.message : undefined })
    }
  }
  return (
    <Card aria-labelledby="long-stay-title">
      <CardHeader id="long-stay-title" title="Long stays" />
      <p className="mb-3 text-xs text-muted">Stays this long or longer get meter readings at check-in and check-out; a guest-paid meter bills the usage on the folio.</p>
      <ul className="space-y-2">
        {d.settings.map((s) => (
          <li key={s.villa.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{s.villa.name}</span>
            <Input aria-label={`${s.villa.name} long stay nights`} type="number" min={1} max={365} className="h-10 w-24" disabled={!d.can.settings} value={values[s.villa.id] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [s.villa.id]: e.target.value }))} />
            {d.can.settings && (
              <Button size="sm" variant="soft" disabled={values[s.villa.id] === String(s.longStayNights)} onClick={() => void save(s.villa.id, s.villa.name)}>
                Save
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** Electricity, water and gas: meters per villa, readings, monthly consumption and what it billed. */
export default function UtilitiesPage() {
  const { villaOps, clock } = useServices()
  const toast = useToast()
  const data = useResource('villaOps.utilities', () => villaOps.utilities())
  const [params, setParams] = useSearchParams()
  const { sub, back } = useSubPage('/maintenance/utilities')
  const [chartKind, setChartKind] = useState<MeterKind>('electricity')
  const [month, setMonth] = useState<string | null>(null)

  function update(next: Record<string, string>) {
    const search = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) search.set(k, v)
      else search.delete(k)
    }
    setParams(search, { replace: true })
  }

  if (data.status === 'error' && !data.data) return <ErrorState error={data.error} onRetry={data.reload} />
  if (!data.data) return <CardSkeleton lines={8} />
  const d = data.data
  const villa = params.get('villa') ?? ''
  const kind = (METER_KINDS.find((k) => k === params.get('kind')) ?? 'all') as MeterKind | 'all'
  const payer = params.get('payer') ?? ''
  const q = (params.get('q') ?? '').toLowerCase()
  const meterBase = d.meters.filter((m) => (!villa || m.villaId === villa) && (!payer || m.payer === payer) && (!q || [m.number, m.villaName, m.unitCode].some((v) => v.toLowerCase().includes(q))))
  const meters = kind === 'all' ? meterBase : meterBase.filter((m) => m.kind === kind)
  const readingRows = d.readings.filter((r) => (!villa || r.villaId === villa) && (kind === 'all' || r.kind === kind) && (!q || [r.meterNumber, r.villaName, r.bookingCode ?? ''].some((v) => v.toLowerCase().includes(q))) && (!month || r.on.slice(0, 7) === month))
  const unitOf = METER_UNIT_OF[chartKind]
  const thisMonth = d.today.slice(0, 7)
  const sum = (list: readonly number[]) => list.reduce((s, v) => s + v, 0)
  const filtered = kind !== 'all' || !!villa || !!payer || !!q || !!month

  if (sub === 'reading' && d.can.edit)
    return (
      <>
        <PageBar fallback="/maintenance/utilities" label="Utilities" />
        <Card aria-label="Record a reading">
          <ReadingForm
            meters={d.meters.filter((m) => m.active)}
            today={d.today}
            onDone={(r) => {
              toast({ title: `Read ${d.meters.find((m) => m.id === r.meterId)?.number ?? 'the meter'}`, description: `${r.consumption} used since the last reading, ${billedLine(r).toLowerCase()}` })
              back()
              data.reload()
            }}
            onCancel={back}
          />
        </Card>
      </>
    )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted">Staff read every meter once a month, and at check-in and check-out on long stays. Usage a guest pays lands on the folio; usage the owner pays lands on the owner statement.</p>
        <div className="flex flex-wrap gap-2">
          {d.can.edit && d.meters.length > 0 && (
            <Link to="/maintenance/utilities/reading" className={buttonStyles({ variant: 'card' })}>
              <Gauge aria-hidden className="size-4" /> Reading
            </Link>
          )}
          {d.can.create && (
            <Link to="/maintenance/utilities/meters/new" className={buttonStyles({ variant: 'accent' })}>
              <Plus aria-hidden className="size-4" /> Meter
            </Link>
          )}
        </div>
      </div>
      <div className="stagger grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile label="Meters in use" value={d.meters.filter((m) => m.active).length} onClick={() => setParams({}, { replace: true })} />
        <StatTile label="Readings this month" value={d.readings.filter((r) => r.on.slice(0, 7) === thisMonth).length} active={month === thisMonth} onClick={() => setMonth(month === thisMonth ? null : thisMonth)} />
        <StatTile label="Billed to guests" value={money(sum(d.perVilla.map((v) => v.billedGuest)))} active={payer === 'guest'} onClick={() => update({ payer: payer === 'guest' ? '' : 'guest' })} />
        <StatTile label="Billed to owners" value={money(sum(d.perVilla.map((v) => v.billedOwner)))} active={payer === 'owner'} onClick={() => update({ payer: payer === 'owner' ? '' : 'owner' })} />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card aria-labelledby="consumption-title" className="min-w-0">
          <CardHeader id="consumption-title" title="Consumption per month" action={<Tabs label="Meter kind" options={METER_KINDS.map((k) => ({ value: k, label: METER_KIND_LABEL[k] }))} value={chartKind} onChange={setChartKind} />} />
          <ColumnChart
            className="h-56"
            label={`${METER_KIND_LABEL[chartKind]} per month, ${unitOf}`}
            data={d.months.map((m, i) => ({ key: m, label: shortMonth(`${m}-01`), value: d.byKind[chartKind][i] ?? 0 }))}
            selected={month}
            onSelect={(m) => {
              setMonth(month === m ? null : m)
              update({ kind: chartKind })
            }}
            format={(v) => `${v.toLocaleString('en-US')} ${unitOf}`}
          />
          <p className="mt-3 text-xs text-muted">Pick a month to list its readings below.</p>
        </Card>
        <LongStayCard key={d.settings.map((s) => s.longStayNights).join()} d={d} onSaved={data.reload} />
      </div>
      <Card className="p-0" aria-label="Per villa">
        <ListTable
          label="Consumption per villa, six months"
          rows={d.perVilla}
          rowKey={(r) => r.villa.id}
          href={(r) => `/maintenance/utilities?villa=${r.villa.id}`}
          defaultSort={{ key: 'villa', dir: 'asc' }}
          empty={<EmptyState title="No meters yet" />}
          columns={[
            { key: 'villa', header: 'Villa', cell: (r) => r.villa.name, value: (r) => r.villa.name },
            { key: 'el', header: 'Electricity, kWh', align: 'right', cell: (r) => <span className="tabular">{r.electricity.toLocaleString('en-US')}</span>, value: (r) => r.electricity },
            { key: 'wa', header: 'Water, m3', align: 'right', cell: (r) => <span className="tabular">{r.water.toLocaleString('en-US')}</span>, value: (r) => r.water, hide: 'lg' },
            { key: 'gas', header: 'Gas, m3', align: 'right', cell: (r) => <span className="tabular">{r.gas.toLocaleString('en-US')}</span>, value: (r) => r.gas, hide: 'xl' },
            { key: 'guest', header: 'Billed to guests', align: 'right', cell: (r) => <span className="tabular">{money(r.billedGuest)}</span>, value: (r) => r.billedGuest, hide: 'lg' },
            { key: 'owner', header: 'Billed to owners', align: 'right', cell: (r) => <span className="tabular">{money(r.billedOwner)}</span>, value: (r) => r.billedOwner, hide: 'lg' },
          ]}
          card={(r) => (
            <div>
              <p className="font-medium">{r.villa.name}</p>
              <p className="text-xs text-muted">
                {r.electricity.toLocaleString('en-US')} kWh · {r.water.toLocaleString('en-US')} m3 · {money(r.billedGuest + r.billedOwner)} billed
              </p>
            </div>
          )}
        />
      </Card>
      <Card className="p-0">
        <TableToolbar
          chips={(['all', ...METER_KINDS] as const).map((k) => ({ value: k, label: k === 'all' ? 'All' : METER_KIND_LABEL[k], count: k === 'all' ? meterBase.length : meterBase.filter((m) => m.kind === k).length }))}
          chip={kind}
          onChip={(k) => update({ kind: k === 'all' ? '' : k })}
          summary={`${meters.length} of ${d.meters.length} meters`}
          search={<Input className="h-10" icon={<Search className="size-4" />} placeholder="Meter, villa or stay" aria-label="Search meters" value={params.get('q') ?? ''} onChange={(e) => update({ q: e.target.value })} />}
          filters={
            <>
              <Select aria-label="Villa" value={villa} options={[{ value: '', label: 'All villas' }, ...d.villas.map((v) => ({ value: v.id, label: v.name }))]} onChange={(e) => update({ villa: e.target.value })} />
              <Select aria-label="Who pays" value={payer} options={[{ value: '', label: 'Anyone pays' }, ...METER_PAYERS.map((p) => ({ value: p, label: METER_PAYER_LABEL[p] }))]} onChange={(e) => update({ payer: e.target.value })} />
            </>
          }
          active={filtered}
          onClear={() => {
            setMonth(null)
            setParams({}, { replace: true })
          }}
        />
        <ListTable
          label="Meters"
          rows={meters}
          rowKey={(m) => m.id}
          href={(m) => meterPath(m.id)}
          defaultSort={{ key: 'number', dir: 'asc' }}
          exportName="meters"
          exportDate={clock.today()}
          empty={<EmptyState title="No meter matches" />}
          columns={[
            { key: 'number', header: 'Meter', cell: (m) => <span className="font-mono text-xs">{m.number}</span>, value: (m) => m.number },
            { key: 'kind', header: 'Kind', cell: (m) => METER_KIND_LABEL[m.kind], value: (m) => m.kind },
            { key: 'where', header: 'Serves', cell: (m) => `${m.villaName}${m.unitCode ? `, ${m.unitCode}` : ''}`, value: (m) => m.villaName, hide: 'lg' },
            { key: 'tariff', header: 'Tariff', align: 'right', cell: (m) => <span className="tabular">{money(m.tariff)} / {m.unit}</span>, value: (m) => m.tariff, hide: 'xl' },
            { key: 'payer', header: 'Pays', cell: (m) => <Tag tone={m.payer === 'guest' ? 'info' : m.payer === 'owner' ? 'warning' : 'neutral'}>{METER_PAYER_LABEL[m.payer]}</Tag>, value: (m) => m.payer },
            { key: 'last', header: 'Last reading', cell: (m) => (m.last ? `${m.last.value} ${m.unit}, ${shortDay(m.last.on)}` : 'Never read'), value: (m) => m.last?.on ?? '', hide: 'lg' },
            ...(d.can.edit
              ? [
                  {
                    key: 'edit',
                    header: '',
                    align: 'right' as const,
                    cell: (m: Data['meters'][number]) => <EditIcon to={meterPath(m.id)} name={m.number} />,
                  },
                ]
              : []),
          ]}
          card={(m) => (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {METER_KIND_LABEL[m.kind]} <span className="font-mono text-xs text-muted">{m.number}</span>
                </p>
                <p className="truncate text-xs text-muted">
                  {m.villaName}
                  {m.unitCode && `, ${m.unitCode}`} · {m.last ? `${m.last.value} ${m.unit} on ${shortDay(m.last.on)}` : 'never read'}
                </p>
              </div>
            </div>
          )}
        />
      </Card>
      <Card className="p-0">
        <ListTable
          label={month ? `Readings in ${shortMonth(`${month}-01`)}` : 'Readings'}
          rows={readingRows}
          rowKey={(r) => r.id}
          href={(r) => (r.bookingId ? `/bookings/${r.bookingId}` : meterPath(r.meterId))}
          defaultSort={{ key: 'on', dir: 'desc' }}
          exportName="meter-readings"
          exportDate={clock.today()}
          empty={<EmptyState title="No reading matches" />}
          columns={[
            { key: 'on', header: 'Date', cell: (r) => shortDay(r.on), value: (r) => r.on },
            { key: 'meter', header: 'Meter', cell: (r) => <span className="font-mono text-xs">{r.meterNumber}</span>, value: (r) => r.meterNumber },
            { key: 'for', header: 'For', cell: (r) => `${READING_PURPOSE_LABEL[r.purpose]}${r.bookingCode ? `, ${r.bookingCode}` : ''}${r.replacement ? ', new meter' : ''}`, value: (r) => r.purpose, hide: 'lg' },
            { key: 'value', header: 'Value', align: 'right', cell: (r) => <span className="tabular">{r.value.toLocaleString('en-US')}</span>, value: (r) => r.value, hide: 'xl' },
            { key: 'used', header: 'Used', align: 'right', cell: (r) => <span className="tabular">{r.consumption.toLocaleString('en-US')} {r.unit}</span>, value: (r) => r.consumption },
            { key: 'billed', header: 'Billed', align: 'right', cell: (r) => billedLine(r), value: (r) => r.amount, hide: 'lg' },
          ]}
          card={(r) => (
            <div>
              <p className="font-medium">
                <span className="font-mono text-xs">{r.meterNumber}</span> · {r.consumption.toLocaleString('en-US')} {r.unit}
              </p>
              <p className="text-xs text-muted">
                {shortDay(r.on)} · {READING_PURPOSE_LABEL[r.purpose]}
                {r.bookingCode && `, ${r.bookingCode}`} · {billedLine(r)}
              </p>
            </div>
          )}
        />
      </Card>
    </div>
  )
}
