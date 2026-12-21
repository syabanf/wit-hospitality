import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { EVENT_TYPE, GROUP_STATUS, type SalesGroup } from '@/domain/sales/model'
import { groupValue } from '@/domain/sales/rules'
import { count, moneyCompact, plural } from '@/lib/format'
import { StatusPill } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { FactGrid, Headline } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { Tabs } from '../../ui/Tabs'
import { when } from '../relations/shared'
import { Missing } from '../../ui/States'
import { SalesPage } from './kit'
import { GroupActions } from './records'
import { GROUP_TONE, type SalesAct } from './useSales'

/** The parts of a group record; each opens at its own address under the group. */
const PARTS = [
  { value: '', label: 'Enquiry' },
  { value: 'displacement', label: 'Displacement' },
  { value: 'space', label: 'Space and blocks' },
  { value: 'finance', label: 'Deposits' },
  { value: 'beo', label: 'BEO' },
  { value: 'rooming', label: 'Rooming list' },
  { value: 'cut-off', label: 'Cut-off' },
  { value: 'attrition', label: 'Attrition' },
  { value: 'settlement', label: 'Settlement' },
  { value: 'history', label: 'History' },
] as const
export type GroupPart = (typeof PARTS)[number]['value']

export interface GroupProps {
  w: SalesWorkspace
  act: SalesAct
  g: SalesGroup
}

/** The heading and the tabs every page of a group shares. */
export function GroupShell({ part, children }: { part: GroupPart; children: (props: GroupProps) => ReactNode }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  return (
    <SalesPage>
      {(w, act) => {
        const g = w.groups.find((x) => x.id === id)
        if (!g) return <><PageBar fallback="/sales/groups" label="Groups" /><Missing what="group" /></>
        return (
          <>
            <div className="print:hidden">
              <PageBar fallback="/sales/groups" label="Groups" actions={<GroupActions act={act} row={g} page />} />
              <Card className="mb-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-muted">{g.code}</p>
                    <Headline>{g.name}</Headline>
                    <p className="mt-1 text-sm text-muted">
                      <Link to={`/sales/accounts/${g.accountId}`} className="text-accent-text hover:underline">{w.accountName(g.accountId)}</Link> · {EVENT_TYPE.map[g.type]} · {w.villaName(g.villaId)}
                    </p>
                  </div>
                  <StatusPill tone={GROUP_TONE[g.status]}>{GROUP_STATUS.map[g.status]}</StatusPill>
                </div>
                <FactGrid
                  className="mt-4 grid-cols-2 lg:grid-cols-4"
                  facts={[
                    ['Start', when(g.start)],
                    ['End', when(g.end)],
                    ['Size', `${count(g.pax)} people, ${g.rooms ? plural(g.rooms, 'room') : 'no rooms'}`],
                    ['Value', moneyCompact(groupValue(g))],
                  ]}
                />
              </Card>
              <div className="no-scrollbar mb-4 overflow-x-auto">
                <Tabs label="Group" value={part} onChange={(p) => navigate(`/sales/groups/${g.id}${p && `/${p}`}`, { replace: true })} options={PARTS} />
              </div>
            </div>
            {children({ w, act, g })}
          </>
        )
      }}
    </SalesPage>
  )
}
