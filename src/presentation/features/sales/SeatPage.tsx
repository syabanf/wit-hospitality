import { Link, useParams } from 'react-router'
import { LockOpen } from 'lucide-react'
import { ACCOUNT_STATUS, POSITION } from '@/domain/sales/model'
import { isOpen } from '@/domain/sales/rules'
import { fullDay } from '@/lib/dates'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { DataTable } from '../../ui/DataTable'
import { FactGrid, Headline } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { Missing } from '../../ui/States'
import { DeleteButton } from './actions'
import { Panel, SalesPage } from './kit'
import { SeatForm } from './SeatForm'
import { SEAT_STATE, SEAT_TONE, seatState } from './useSales'

/** S30, one person: their role and reach, the accounts they hold, and the handover when they leave. */
export default function SeatPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const s = w.seats.find((x) => x.id === id)
        if (!s) return <><PageBar fallback="/sales/team" label="Sales team" /><Missing what="person" /></>
        const accounts = w.accounts.filter((a) => a.ownerId === s.id && a.status !== 'closed')
        const team = w.seats.filter((x) => x.managerId === s.id)
        const { lastSeenOn: _seen, ...rest } = s
        return (
          <>
            <PageBar
              fallback="/sales/team"
              label="Sales team"
              actions={
                <>
                  {s.locked && w.may('saveSeat') && <Button loading={act.busy === 'unlock'} onClick={() => void act.run('saveSeat', { ...rest, locked: false, handOverTo: null, reason: '' }, `${s.name} can work again`, 'unlock')}><LockOpen aria-hidden className="size-4" /> Unlock</Button>}
                  <DeleteButton act={act} name={s.name} command="deleteSeat" input={{ id: s.id }} size="md" effect="Their targets go too. The console login stays." />
                </>
              }
            />
            <div className="space-y-4">
              <Card>
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <Headline>{s.name}</Headline>
                  <StatusPill tone={SEAT_TONE[seatState(s)]}>{SEAT_STATE[seatState(s)]}</StatusPill>
                </div>
                <FactGrid
                  className="grid-cols-2 lg:grid-cols-4"
                  facts={[
                    ['Role', POSITION.map[s.position]],
                    ['Email', <span key="email" className="break-all">{s.email}</span>],
                    ['Manager', s.managerId ? w.seatName(s.managerId) : 'Nobody'],
                    ['Allowed properties', s.villaIds.map(w.villaName).join(', ') || 'Every property of the login'],
                    ['Owned accounts', accounts.length],
                    ['Open deals', w.opportunities.filter((o) => o.ownerId === s.id && isOpen(o)).length],
                    ['Team', team.map((x) => x.name).join(', ') || 'None'],
                    ['Last sign-in', s.lastSeenOn ? fullDay(s.lastSeenOn) : 'Never'],
                  ]}
                />
              </Card>
              {w.may('saveSeat') && <Panel title="Edit user"><SeatForm key={JSON.stringify(s)} w={w} act={act} seat={s} owned={accounts.length} /></Panel>}
              <Panel title="Accounts they hold">
                {accounts.length === 0 ? <p className="text-sm text-muted">None.</p> : (
                  <DataTable
                    label="Accounts they hold"
                    rows={accounts}
                    rowKey={(a) => a.id}
                    columns={[
                      { key: 'name', header: 'Account', cell: (a) => <Link to={`/sales/accounts/${a.id}`} className="font-medium text-accent-text hover:underline">{a.name}</Link> },
                      { key: 'tier', header: 'Tier', cell: (a) => a.tier ?? 'Not set' },
                      { key: 'villa', header: 'Property', cell: (a) => w.villaName(a.villaId) },
                      { key: 'status', header: 'Status', cell: (a) => ACCOUNT_STATUS.map[a.status] },
                    ]}
                  />
                )}
              </Panel>
            </div>
          </>
        )
      }}
    </SalesPage>
  )
}
