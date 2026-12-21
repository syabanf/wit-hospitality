import type { SpaceHold } from '@/domain/sales/model'
import { EditButton } from './actions'
import type { SalesAct } from './useSales'

/** Moves or lengthens a hold; the diary and the group page share it. */
export function EditHold({ act, hold: h }: { act: SalesAct; hold: SpaceHold }) {
  const { w } = act
  const villaId = w.spaces.find((s) => s.id === h.spaceId)?.villaId
  return (
    <EditButton
      act={act}
      name="this hold"
      spec={{
        command: 'editHold',
        current: h,
        fields: [
          { name: 'spaceId', label: 'Space', type: 'select', value: h.spaceId, options: w.spaces.filter((s) => s.villaId === villaId && (s.active || s.id === h.spaceId)).map((s) => ({ value: s.id, label: `${s.name}, up to ${s.capacity}` })) },
          { name: 'pax', label: 'People', type: 'number', value: h.pax },
          { name: 'start', label: 'From', type: 'datetime-local', value: h.start },
          { name: 'end', label: 'Until', type: 'datetime-local', value: h.end },
        ],
        input: (v) => ({ id: h.id, spaceId: v.text('spaceId'), pax: v.num('pax'), start: v.text('start'), end: v.text('end') }),
      }}
    />
  )
}
