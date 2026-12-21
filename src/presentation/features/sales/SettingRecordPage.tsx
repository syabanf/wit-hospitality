import { Link, useParams } from 'react-router'
import { MASTER } from '@/domain/sales/model'
import { masterUsage } from '@/domain/sales/rules'
import { fullDay } from '@/lib/dates'
import { count, plural } from '@/lib/format'
import { DataTable } from '../../ui/DataTable'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { when } from '../relations/shared'
import { OnOff, Panel, SalesPage } from './kit'
import { MASTER_VALUE } from './recordFields'
import { MasterActions, SpaceActions } from './records'

/** S32, one entry: a function space with its holds, or an item of a master list with its use. */
export default function SettingRecordPage() {
  const { kind = '', id = '' } = useParams()
  const bar = { fallback: `/sales/settings?tab=${kind}`, label: 'Sales master data' }
  return (
    <SalesPage>
      {(w, act) => {
        const space = kind === 'spaces' && w.spaces.find((x) => x.id === id)
        if (space) {
          const holds = w.holds.filter((h) => h.spaceId === id).sort((a, b) => a.start.localeCompare(b.start))
          return (
            <RecordPage {...bar} title={space.name} tag={<OnOff on={space.active} />} actions={<SpaceActions act={act} row={space} page />} facts={[['Property', w.villaName(space.villaId)], ['Capacity', `${count(space.capacity)} people`], ['Holds', holds.length || 'None'], ['Diary', <Link key="diary" to={`/sales/diary?space=${id}`} className="text-accent-text hover:underline">Open the diary</Link>]]}>
              <Panel title="Holds">
                {holds.length === 0 ? <p className="text-sm text-muted">No group holds this space.</p> : (
                  <DataTable
                    label="Holds"
                    rows={holds}
                    rowKey={(h) => h.id}
                    columns={[
                      { key: 'group', header: 'Group', cell: (h) => <Link to={`/sales/groups/${h.groupId}/space`} className="font-medium hover:underline">{w.groups.find((g) => g.id === h.groupId)?.name ?? 'Another team'}</Link> },
                      { key: 'start', header: 'From', cell: (h) => when(h.start) },
                      { key: 'end', header: 'Until', cell: (h) => when(h.end) },
                      { key: 'pax', header: 'People', align: 'right', cell: (h) => count(h.pax) },
                    ]}
                  />
                )}
              </Panel>
            </RecordPage>
          )
        }
        const m = w.master.find((x) => x.id === id && x.kind === kind)
        if (!m) return <><PageBar {...bar} /><Missing what="master item" /></>
        const used = masterUsage(w, m)
        return <RecordPage {...bar} title={m.label} tag={<OnOff on={m.active} />} actions={<MasterActions act={act} row={m} page />} facts={[['List', MASTER.map[m.kind]], ['Code', m.code], [MASTER_VALUE[m.kind], m.value || 'None'], ['Effective', fullDay(m.effective)], ['Used by', used ? plural(used, 'record') : 'Nothing'], ['Updated by', `${m.updatedBy}, ${fullDay(m.updatedAt.slice(0, 10))}`]]} />
      }}
    </SalesPage>
  )
}
