import { useState } from 'react'
import type { StockItem } from '@/domain/stock'
import { money } from '@/lib/format'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { fieldErrors } from '../../ui/fieldErrors'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'

interface Line {
  itemId: string
  quantity: number
}

function KitForm({ groupId, lines, amenities, onSaved, onCancel }: { groupId: string; lines: readonly Line[]; amenities: readonly StockItem[]; onSaved: () => void; onCancel: () => void }) {
  const { stock } = useServices()
  const [draft, setDraft] = useState<Record<string, number>>(() => Object.fromEntries(lines.map((l) => [l.itemId, l.quantity])))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setError('')
    try {
      await stock.saveKit(groupId, Object.entries(draft).map(([itemId, quantity]) => ({ itemId, quantity })))
      onSaved()
    } catch (e) {
      setError(Object.values(fieldErrors(e))[0] ?? 'Could not save the kit.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {amenities.map((i) => (
          <li key={i.id} className="flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate text-sm">{i.name}</span>
            <Input aria-label={`${i.name} per turnover`} className="h-10 w-20" type="number" inputMode="numeric" min={0} value={draft[i.id] ?? ''} onChange={(e) => setDraft({ ...draft, [i.id]: Number(e.target.value) })} />
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-xs font-medium text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button variant="accent" loading={saving} onClick={() => void save()}>
          Save kit
        </Button>
        <Button variant="soft" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

/** The amenity kit of one room type: what each turnover takes from the store. */
export default function KitPage() {
  const { stock } = useServices()
  const { can } = useAccess()
  const resource = useResource('stock.overview', () => stock.overview())
  const bar = { fallback: '/stock?tab=kits', label: 'Kits and minibar' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="kit" back={{ to: bar.fallback, label: 'Back to the kits' }}>
      {(d) => {
        const k = d.kits.find((x) => x.group.id === id)
        if (!k) return <><PageBar {...bar} /><Missing what="kit" /></>
        const item = (itemId: string) => d.items.find((i) => i.id === itemId)
        return (
          <RecordPage
            {...bar}
            title={`${k.group.name} kit`}
            facts={[
              ['Villa', k.villaName],
              ['Per turnover', k.lines.map((l) => `${l.quantity} × ${item(l.itemId)?.name ?? l.itemId}`).join(', ') || 'No kit'],
              ['Cost per turnover', money(k.lines.reduce((s, l) => s + l.quantity * (item(l.itemId)?.averageCost ?? 0), 0))],
            ]}
          >
            {can('maintenance', 'edit') && (
              <Card aria-labelledby="kit-form">
                <CardHeader id="kit-form" title="Quantity per amenity" />
                <KitForm groupId={k.group.id} lines={k.lines} amenities={d.items.filter((i) => i.kind === 'amenity' && i.active)} onSaved={() => saved({ title: 'Saved the amenity kit' })} onCancel={back} />
              </Card>
            )}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
