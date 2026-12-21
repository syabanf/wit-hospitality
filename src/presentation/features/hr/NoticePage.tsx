import { useState, type FormEvent } from 'react'
import type { Announcement, AnnouncementInput } from '@/domain/people'
import type { Villa } from '@/domain/property'
import { fullDay } from '@/lib/dates'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { fieldErrors } from '../../ui/fieldErrors'
import { Field, Textarea } from '../../ui/Form'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { Switch } from '../../ui/Switch'
import type { ToastInput } from '../../ui/useToast'

function NoticeForm({ initial, villas, onSaved, onCancel }: { initial?: Announcement; villas: readonly Villa[]; onSaved: (note: ToastInput) => void; onCancel: () => void }) {
  const { people } = useServices()
  const [pinned, setPinned] = useState(initial?.pinned ?? false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const input: AnnouncementInput = { title: String(f.get('title') ?? ''), body: String(f.get('body') ?? ''), pinned: pinned, villaId: String(f.get('villa') ?? '') || null }
    setBusy(true)
    setErrors({})
    try {
      const a = initial ? await people.updateAnnouncement(initial.id, input) : await people.createAnnouncement(input)
      onSaved({ title: initial ? 'Notice saved' : 'Notice published', description: a.title })
    } catch (error) {
      setErrors(fieldErrors(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="div" aria-label={initial ? 'Edit notice' : 'New notice'}>
      <form onSubmit={(e) => void save(e)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Title" htmlFor="an-title" error={errors.title}>
          <Input id="an-title" name="title" defaultValue={initial?.title} />
        </Field>
        <Field label="Audience" htmlFor="an-villa">
          <Select id="an-villa" name="villa" className="w-full" defaultValue={initial?.villaId ?? ''} options={[{ value: '', label: 'Everyone' }, ...villas.map((v) => ({ value: v.id, label: `${v.name} team` }))]} />
        </Field>
        <Field label="Notice" htmlFor="an-body" error={errors.body ?? errors.form} className="sm:col-span-2">
          <Textarea id="an-body" name="body" rows={4} defaultValue={initial?.body} />
        </Field>
        <div className="flex items-center gap-3 sm:col-span-2">
          <Switch label="Pinned" checked={pinned} onChange={setPinned} />
          <span className="text-sm">Pin to the top</span>
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" variant="accent" loading={busy}>
            {initial ? 'Save notice' : 'Publish'}
          </Button>
          <Button variant="soft" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  )
}

/** One notice: its text, who reads it, and the form that changes it. */
export default function NoticePage() {
  const { people } = useServices()
  const { can } = useAccess()
  const resource = useResource('people.announcements', () => people.announcements())
  const bar = { fallback: '/hr/announcements', label: 'Announcements' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="notice" back={{ to: bar.fallback, label: 'Back to the notices' }}>
      {(d) => {
        const a = d.announcements.find((x) => x.id === id)
        if (id && !a) return <><PageBar {...bar} /><Missing what="notice" /></>
        return (
          <RecordPage {...bar} title={a?.title} tag={a?.pinned && <Tag tone="accent">Pinned</Tag>} facts={a && [['Audience', a.villaId ? (d.catalog.villas.find((v) => v.id === a.villaId)?.name ?? a.villaId) : 'Everyone'], ['Published', fullDay(a.publishedOn)], ['By', a.by]]}>
            {a && <Card aria-label="Notice"><p className="text-sm whitespace-pre-line">{a.body}</p></Card>}
            {can('hr', a ? 'edit' : 'create') && <NoticeForm initial={a} villas={d.catalog.villas} onSaved={saved} onCancel={back} />}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
