import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { KeyRound } from 'lucide-react'
import type { RentalView, SafeBoxView } from '@/application/relations'
import { BOX_ENTRY_LABEL, SAFE_BOX_SIZE_LABEL, SAFE_BOX_SIZES, SAFE_BOX_STATUS_LABEL, SIGNATURE_LABEL, type SafeBoxSize, type Signed } from '@/domain/relations'
import { useAccess } from '../../hooks/useAccess'
import { useGoBack } from '../../hooks/useGoBack'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { Field } from '../../ui/Form'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { CheckRow } from '../shared/CheckRow'
import { BOX_TONE, useRun, when } from './shared'
import { SignaturePad } from './SignaturePad'

const UNSIGNED: Signed = { signature: 'paper', signatureData: '' }

interface RentalPanelProps {
  rental: RentalView
  edit: boolean
  busy: string | null
  errors: Record<string, string>
  run: (key: string, title: string, action: () => Promise<unknown>) => Promise<boolean>
  signed: Signed
  setSigned: (s: Signed) => void
}

/** A box in use: the guest, the key, the log, an access and the close at check-out. */
function RentalPanel({ rental: r, edit, busy, errors, run, signed, setSigned }: RentalPanelProps) {
  const { safeBoxes } = useServices()
  const [action, setAction] = useState<'add' | 'take' | 'close'>('take')
  const [keyBack, setKeyBack] = useState(true)
  return (
    <>
      <CardHeader id="sb-panel" title="In use" action={<Tag tone="info">{r.number}</Tag>} />
      <p className="text-sm">
        <Link to={`/bookings/${r.bookingId}`} className="text-accent-text hover:underline">
          {r.guestName}, {r.bookingCode}
        </Link>
      </p>
      <p className="text-xs text-muted">
        Key {r.keyNumber} · opened {when(r.openedAt)} by {r.openedBy}
        {r.items && ` · ${r.items}`}
      </p>
      <ol className="mt-3 space-y-1.5 text-sm">
        {r.log.map((e, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{BOX_ENTRY_LABEL[e.kind]}</span>
            <span className="text-xs text-muted">
              {when(e.at)} · {e.by} · {SIGNATURE_LABEL[e.signature]}
            </span>
            {e.signatureData && <img src={e.signatureData} alt={`Signature, ${BOX_ENTRY_LABEL[e.kind].toLowerCase()}`} className="h-8 rounded border border-line bg-on-ink" />}
          </li>
        ))}
      </ol>
      {edit && (
        <form
          className="mt-4 space-y-3 border-t border-line pt-4"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            const note = String(f.get('note') ?? '')
            if (action === 'close') void run('close', `Closed box ${r.boxNumber}`, () => safeBoxes.close(r, { keyReturned: keyBack, keyFee: keyBack ? 0 : Number(f.get('keyFee') || 0), note, ...signed }))
            else void run('access', `Logged box ${r.boxNumber}`, () => safeBoxes.access(r, { kind: action, note, ...signed }))
          }}
        >
          <Field label="What the guest does" htmlFor="sb-action" error={errors.kind}>
            <Select id="sb-action" className="w-full" value={action} onChange={(e) => setAction(e.target.value as typeof action)} options={[{ value: 'take', label: 'Takes items out' }, { value: 'add', label: 'Adds items' }, { value: 'close', label: 'Closes the box, returns the key' }]} />
          </Field>
          {action === 'close' && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={keyBack} onChange={(e) => setKeyBack(e.target.checked)} className="size-4 accent-accent" />
                Key returned
              </label>
              {!keyBack && (
                <Field label="Lost key fee, rupiah" htmlFor="sb-fee" error={errors.keyFee} hint="Goes on the folio; zero to waive it">
                  <Input id="sb-fee" name="keyFee" type="number" min={0} step={1} defaultValue={0} inputMode="numeric" />
                </Field>
              )}
            </>
          )}
          <Field label="Note" htmlFor="sb-access-note">
            <Input id="sb-access-note" name="note" />
          </Field>
          <SignaturePad id="sb-sign" value={signed} onChange={setSigned} error={errors.signature} />
          {errors.form && <p className="text-xs font-medium text-danger">{errors.form}</p>}
          <Button type="submit" variant={action === 'close' ? 'accent' : 'solid'} loading={busy === 'close' || busy === 'access'}>
            {action === 'close' ? 'Close the box' : 'Log the access'}
          </Button>
        </form>
      )}
    </>
  )
}

/** The box itself: its number, size and note; the same form adds one. */
function BoxForm({ box, villaId, run, busy, errors }: { box?: SafeBoxView; villaId: string } & ReturnType<typeof useRun>) {
  const { safeBoxes } = useServices()
  const back = useGoBack('/safe-boxes')
  return (
    <Card aria-labelledby="sb-form">
      <CardHeader id="sb-form" title={box ? 'Edit the box' : 'Add a box'} />
      <form
        className="space-y-3"
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          void run('box', box ? `Saved box ${box.number}` : 'Added the box', () => safeBoxes.save(box?.id ?? null, { villaId, number: String(f.get('number') ?? ''), size: String(f.get('size')) as SafeBoxSize, note: String(f.get('note') ?? ''), outOfOrder: f.get('outOfOrder') === 'on' })).then((ok) => ok && !box && back())
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Box number" htmlFor="sb-number" error={errors.number}>
            <Input id="sb-number" name="number" defaultValue={box?.number} />
          </Field>
          <Field label="Size" htmlFor="sb-size" error={errors.size}>
            <Select id="sb-size" name="size" className="w-full" defaultValue={box?.size} options={SAFE_BOX_SIZES.map((s) => ({ value: s, label: SAFE_BOX_SIZE_LABEL[s] }))} />
          </Field>
        </div>
        <Field label="Note" htmlFor="sb-note">
          <Input id="sb-note" name="note" placeholder="Behind the front desk" defaultValue={box?.note} />
        </Field>
        {box && <CheckRow name="outOfOrder" label="Out of order" defaultChecked={box.status === 'out_of_order'} />}
        <Button type="submit" variant="solid" loading={busy === 'box'}>
          {box ? 'Save the box' : 'Add the box'}
        </Button>
      </form>
    </Card>
  )
}

/** One safe deposit box: opened for a guest, logged at each access, closed at check-out, with its past rentals. */
export default function SafeBoxPage() {
  const { safeBoxes } = useServices()
  const { can } = useAccess()
  const [params] = useSearchParams()
  const resource = useResource('safeBoxes.list', () => safeBoxes.list())
  const bar = { fallback: '/safe-boxes', label: 'Safe deposit boxes' }
  const { id } = useRecordForm(bar.fallback, resource.reload)
  const form = useRun(resource.reload)
  const { busy, errors, run } = form
  const [signed, setSigned] = useState<Signed>(UNSIGNED)
  const edit = can('guest', 'edit')
  return (
    <Gate resource={resource} what="box" back={{ to: bar.fallback, label: 'Back to the boxes' }}>
      {(d) => {
        const box = d.boxes.find((b) => b.id === id)
        if (id && !box) return <><PageBar {...bar} /><Missing what="box" /></>
        if (!box) return <RecordPage {...bar}>{edit && <BoxForm villaId={params.get('villa') ?? d.catalog.villas[0]?.id ?? ''} {...form} />}</RecordPage>
        const stays = d.stays.filter((b) => b.place.villa.id === box.villaId)
        const past = d.rentals.filter((r) => r.boxId === box.id && r.status === 'closed')
        return (
          <RecordPage
            {...bar}
            title={`Box ${box.number}`}
            tag={<Tag tone={BOX_TONE[box.status]}>{SAFE_BOX_STATUS_LABEL[box.status]}</Tag>}
            facts={[
              ['Property', d.catalog.villas.find((v) => v.id === box.villaId)?.name ?? box.villaId],
              ['Size', SAFE_BOX_SIZE_LABEL[box.size]],
              ['Held by', box.rental ? box.rental.guestName : 'Nobody'],
              ['Note', box.note || 'None'],
            ]}
          >
            {box.rental ? (
              <Card aria-labelledby="sb-panel">
                <RentalPanel key={box.rental.id} rental={box.rental} edit={edit} busy={busy} errors={errors} run={run} signed={signed} setSigned={setSigned} />
              </Card>
            ) : edit && box.status === 'free' && (
              <Card aria-labelledby="sb-open">
                <CardHeader id="sb-open" title="Open it for a guest" />
                <form
                  className="space-y-3"
                  onSubmit={(e: FormEvent<HTMLFormElement>) => {
                    e.preventDefault()
                    const f = new FormData(e.currentTarget)
                    void run('open', `Opened box ${box.number}`, () => safeBoxes.open({ boxId: box.id, bookingId: String(f.get('bookingId') ?? ''), items: String(f.get('items') ?? ''), keyNumber: String(f.get('keyNumber') ?? ''), ...signed }))
                  }}
                >
                  <Field label="Stay" htmlFor="sb-stay" error={errors.bookingId}>
                    <Select id="sb-stay" name="bookingId" className="w-full" options={stays.map((b) => ({ value: b.id, label: `${b.guestName} · ${b.code}, ${b.unitCode}` }))} />
                  </Field>
                  <Field label="Items" htmlFor="sb-items" hint="Optional; many guests prefer not to say">
                    <Input id="sb-items" name="items" placeholder="Passports, a watch" />
                  </Field>
                  <Field label="Key handed" htmlFor="sb-key" error={errors.keyNumber}>
                    <Input id="sb-key" name="keyNumber" placeholder="K-07" />
                  </Field>
                  <SignaturePad id="sb-sign-open" value={signed} onChange={setSigned} error={errors.signature} />
                  {errors.form && <p className="text-xs font-medium text-danger">{errors.form}</p>}
                  <Button type="submit" variant="accent" loading={busy === 'open'}>
                    <KeyRound aria-hidden className="size-4" /> Open and hand the key
                  </Button>
                </form>
              </Card>
            )}
            {edit && !box.rental && <BoxForm key={box.id} box={box} villaId={box.villaId} {...form} />}
            <Card aria-labelledby="sb-past">
              <CardHeader id="sb-past" title="Past rentals" />
              {past.length === 0 ? <p className="text-sm text-muted">Nobody has returned this box yet.</p> : (
                <ul className="divide-y divide-line text-sm">
                  {past.map((r) => (
                    <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="font-medium"><span className="mr-2 font-mono text-xs text-muted">{r.number}</span><Link to={`/bookings/${r.bookingId}`} className="text-accent-text hover:underline">{r.guestName}, {r.bookingCode}</Link></p>
                      <p className="text-xs text-muted">{r.log.map((e) => `${BOX_ENTRY_LABEL[e.kind]} ${when(e.at)} by ${e.by}`).join(' · ')}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </RecordPage>
        )
      }}
    </Gate>
  )
}
