import { useState } from 'react'
import { Link } from 'react-router'
import type { LostItemView } from '@/application/guests'
import { isClosedLost, LOST_STATUS_LABEL, LOST_TRANSITIONS, RETURN_METHOD_LABEL, type LostStatus, type ReturnMethod } from '@/domain/lostFound'
import { fullDay } from '@/lib/dates'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { fieldErrors } from '../../ui/fieldErrors'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { useToast } from '../../ui/useToast'
import { when } from '../relations/shared'
import { AttachmentList } from '../shared/Attachments'
import { LOST_TONE } from './lostTone'

/** The next step on one item: a note, and for a return how and to whom. */
function MoveForm({ item, onDone }: { item: LostItemView; onDone: () => void }) {
  const { lostFound } = useServices()
  const toast = useToast()
  const moves = LOST_TRANSITIONS[item.status].filter((s) => (s !== 'disposed' && s !== 'donated') || item.holdOver)
  const [to, setTo] = useState<LostStatus | ''>(moves[0] ?? '')
  const [method, setMethod] = useState<ReturnMethod>('pickup')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  if (!moves.length) return null

  async function submit(f: FormData) {
    if (!to) return
    setSaving(true)
    setError('')
    try {
      await lostFound.move(item.id, {
        to,
        note: String(f.get('note') ?? ''),
        ...(to === 'returned' ? { returned: { method, to: String(f.get('to') ?? ''), courier: String(f.get('courier') ?? ''), tracking: String(f.get('tracking') ?? '') } } : {}),
      })
      toast({ title: `${item.number} ${LOST_STATUS_LABEL[to].toLowerCase()}` })
      onDone()
    } catch (e) {
      setError(fieldErrors(e).form ?? 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        void submit(new FormData(e.currentTarget))
      }}
    >
      <Select aria-label="Next step" value={to} onChange={(e) => setTo(e.target.value as LostStatus)} options={moves.map((s) => ({ value: s, label: LOST_STATUS_LABEL[s] }))} />
      {to === 'returned' && (
        <>
          <Select aria-label="How" value={method} onChange={(e) => setMethod(e.target.value as ReturnMethod)} options={(['pickup', 'courier'] as const).map((m) => ({ value: m, label: RETURN_METHOD_LABEL[m] }))} />
          <Input name="to" aria-label="Given to" placeholder="Given to" defaultValue={item.guestName ?? ''} className="h-10 w-40" />
          {method === 'courier' && (
            <>
              <Input name="courier" aria-label="Courier" placeholder="Courier" className="h-10 w-32" />
              <Input name="tracking" aria-label="Tracking number" placeholder="Tracking number" className="h-10 w-44 font-mono" />
            </>
          )}
        </>
      )}
      <Input name="note" aria-label="Note" placeholder="Note" className="h-10 min-w-40 flex-1" />
      <Button type="submit" variant="solid" size="sm" loading={saving}>
        Save
      </Button>
      {error && (
        <p role="alert" className="w-full text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </form>
  )
}

/** One found item: where it sits, who it likely belongs to, and each step until it left. */
export default function LostItemPage() {
  const { lostFound } = useServices()
  const { can } = useAccess()
  const resource = useResource('lostFound.list', () => lostFound.list())
  const bar = { fallback: '/lost-found', label: 'Lost and found' }
  const { id } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="item" back={{ to: bar.fallback, label: 'Back to lost and found' }}>
      {(d) => {
        const i = d.items.find((x) => x.id === id)
        if (!i) return <><PageBar {...bar} /><Missing what="item" /></>
        const link = 'text-accent-text hover:underline'
        return (
          <RecordPage
            {...bar}
            title={i.description}
            tag={<Tag tone={LOST_TONE[i.status]}>{LOST_STATUS_LABEL[i.status]}</Tag>}
            facts={[
              ['Number', i.number],
              ['Found', `${fullDay(i.foundOn)} by ${i.foundBy}`],
              ['Where', [i.villaName, i.unitCode, i.where].filter(Boolean).join(', ')],
              ['Stored at', i.storage || 'Not stored yet'],
              ['Likely owner', i.guestName ? <Link key="guest" to={`/guests/${i.guestId}`} className={link}>{i.guestName}</Link> : 'Unknown'],
              ['Booking', i.bookingCode ? <Link key="booking" to={`/bookings/${i.bookingId}`} className={link}>{i.bookingCode}</Link> : 'None'],
              ...(isClosedLost(i.status) ? [] : [['Held until', i.holdOver ? 'Holding period over: dispose of or donate it' : fullDay(i.holdUntil)] as const]),
              ...(i.returned ? [['Returned', [`${RETURN_METHOD_LABEL[i.returned.method]} by ${i.returned.to}`, i.returned.courier, i.returned.tracking].filter(Boolean).join(', ')] as const] : []),
            ]}
          >
            {i.photos.length > 0 && <Card aria-label="Photos"><AttachmentList files={i.photos} /></Card>}
            {can('guest', 'edit') && !isClosedLost(i.status) && (
              <Card aria-labelledby="lost-next">
                <CardHeader id="lost-next" title="Next step" />
                <MoveForm key={i.status} item={i} onDone={resource.reload} />
              </Card>
            )}
            <Card aria-labelledby="lost-history">
              <CardHeader id="lost-history" title="History" />
              <ol className="space-y-1.5 text-sm">
                {i.history.map((e) => <li key={e.at + e.status}><span className="font-medium">{LOST_STATUS_LABEL[e.status]}</span>, {when(e.at)} by {e.by}{e.note && `. ${e.note}`}</li>)}
              </ol>
            </Card>
          </RecordPage>
        )
      }}
    </Gate>
  )
}
