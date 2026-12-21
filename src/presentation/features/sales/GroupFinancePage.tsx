import type { GroupPaymentRow } from '@/domain/sales/model'
import { groupValue, pickedUp, received } from '@/domain/sales/rules'
import { addDays, fullDay, shortDay } from '@/lib/dates'
import { count, money, moneyCompact } from '@/lib/format'
import { GroupedColumns } from '../../charts/GroupedColumns'
import { seriesColor } from '../../charts/colors'
import { Tag } from '../../ui/Badge'
import { DataTable } from '../../ui/DataTable'
import { Select } from '../../ui/Field'
import { FactGrid } from '../../ui/Headline'
import { StatTile } from '../../ui/StatTile'
import { EmptyState } from '../../ui/States'
import { DeleteButton, DialogButton, EditButton, RowButtons } from './actions'
import { ChartCard } from './ChartCard'
import { GroupShell, type GroupProps } from './GroupShell'
import { CommandForm, Panel } from './kit'
import { useFilters } from './useSales'

/** S19: what the client owes, what came in, and the settlement after the event. */
export default function GroupFinancePage() {
  return <GroupShell part="finance">{(p) => <Money {...p}><Deposits {...p} /></Money>}</GroupShell>
}
export function SettlementPage() {
  return <GroupShell part="settlement">{(p) => <Money {...p}><Settlement {...p} /></Money>}</GroupShell>
}

const owed = (g: GroupProps['g']) => g.invoice?.amount ?? Math.max(groupValue(g), g.payments.reduce((s, p) => s + p.amount, 0))

function Money({ w, g, children }: GroupProps & { children: React.ReactNode }) {
  const due = addDays(g.end.slice(0, 10), 7)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Group revenue" value={moneyCompact(owed(g))} hint={g.invoice ? `Invoice ${g.invoice.number}` : 'As offered'} />
        <StatTile label="Received" value={moneyCompact(received(g))} hint={money(received(g))} />
        <StatTile label="Outstanding" value={moneyCompact(owed(g) - received(g))} hint={money(owed(g) - received(g))} />
        <StatTile label="Settlement" value={g.status === 'closed' ? 'Done' : shortDay(due)} hint={g.status !== 'closed' && due < w.today ? 'Late' : 'Seven days after the event'} />
      </div>
      {children}
    </div>
  )
}

function Deposits({ w, act, g }: GroupProps) {
  const f = useFilters()
  const live = g.status !== 'cancelled' && g.status !== 'closed'
  const ref = (p: GroupPaymentRow) => `DEP-${String(g.payments.indexOf(p) + 1).padStart(3, '0')}`
  const stateOf = (p: GroupPaymentRow) => (p.received >= p.amount ? 'paid' : p.due < w.today ? 'late' : 'open')
  const rows = g.payments.filter((p) => !f.get('state') || stateOf(p) === f.get('state'))
  return (
    <>
      <Panel title="Deposit schedule" action={<Select compact aria-label="Status" value={f.get('state')} options={[{ value: '', label: 'Any status' }, { value: 'open', label: 'Open' }, { value: 'late', label: 'Late' }, { value: 'paid', label: 'Paid' }]} onChange={(e) => f.set({ state: e.target.value })} />}>
        {rows.length === 0 ? <p className="text-sm text-muted">{g.payments.length ? 'No payment with this status.' : `No payment scheduled. The first deposit is usually ${w.settings.depositPct}%.`}</p> : (
          <DataTable
            label="Deposit schedule"
            rows={rows}
            rowKey={(p) => p.id}
            columns={[
              { key: 'ref', header: 'Reference', cell: (p) => <span className="font-mono text-xs">{ref(p)}</span> },
              { key: 'due', header: 'Due', cell: (p) => fullDay(p.due) },
              { key: 'amount', header: 'Amount', align: 'right', cell: (p) => money(p.amount) },
              { key: 'received', header: 'Received', align: 'right', cell: (p) => money(p.received) },
              { key: 'on', header: 'Received on', cell: (p) => (p.receivedOn ? fullDay(p.receivedOn) : 'None') },
              { key: 'evidence', header: 'Evidence', cell: (p) => p.evidence || 'None' },
              { key: 'balance', header: 'Balance', align: 'right', cell: (p) => money(p.amount - p.received) },
              { key: 'status', header: 'Status', cell: (p) => <Tag tone={{ paid: 'success', late: 'accent', open: 'neutral' }[stateOf(p)] as 'success' | 'accent' | 'neutral'}>{{ paid: 'Paid', late: 'Late', open: 'Open' }[stateOf(p)]}</Tag> },
              {
                key: 'x',
                header: '',
                align: 'right',
                cell: (p) =>
                  live && (
                    <RowButtons>
                      {p.received < p.amount && w.may('receivePayment') && (
                        <DialogButton title={`Record a payment on ${ref(p)}`} label="Record" variant="accent">
                          {(close) => (
                            <CommandForm
                              act={act}
                              command="receivePayment"
                              id={p.id}
                              submit="Record payment"
                              done="Payment recorded"
                              onDone={close}
                              fields={[
                                { name: 'amount', label: 'Amount received', type: 'number', value: p.amount - p.received },
                                { name: 'receivedOn', label: 'Received on', type: 'date', value: w.today },
                                { name: 'evidence', label: 'Receipt number', wide: true },
                              ]}
                              input={(v) => ({ id: g.id, paymentId: p.id, amount: v.num('amount'), receivedOn: v.text('receivedOn'), evidence: v.text('evidence') })}
                            />
                          )}
                        </DialogButton>
                      )}
                      <EditButton act={act} name={ref(p)} spec={{ command: 'editPayment', current: { id: g.id, paymentId: p.id, due: p.due, amount: p.amount }, fields: [{ name: 'due', label: 'Due', type: 'date', value: p.due }, { name: 'amount', label: 'Amount', type: 'number', value: p.amount }], input: (v) => ({ id: g.id, paymentId: p.id, due: v.text('due'), amount: v.num('amount') }) }} />
                      <DeleteButton act={act} name={ref(p)} command="removePayment" input={{ id: g.id, paymentId: p.id }} effect="It leaves the schedule." />
                    </RowButtons>
                  ),
              },
            ]}
          />
        )}
      </Panel>
      {live && w.may('addPayment') && (
        <Panel title="Schedule a payment">
          <CommandForm act={act} command="addPayment" submit="Add to schedule" done="Payment scheduled" fields={[{ name: 'due', label: 'Due', type: 'date', value: g.optionDate ?? addDays(w.today, 7) }, { name: 'amount', label: 'Amount', type: 'number', value: g.payments.length ? '' : Math.round((groupValue(g) * w.settings.depositPct) / 100) }]} input={(v) => ({ id: g.id, due: v.text('due'), amount: v.num('amount') })} />
        </Panel>
      )}
      <ChartCard w={w} title="Due and received" note="Each scheduled payment, IDR" data={{ head: ['Payment', 'Due', 'Received'], rows: g.payments.map((p) => [ref(p), moneyCompact(p.amount), moneyCompact(p.received)]) }}>
        <GroupedColumns label="Due and received" labels={g.payments.map((p) => shortDay(p.due))} series={[{ id: 'due', label: 'Due', color: seriesColor(2) }, { id: 'received', label: 'Received', color: seriesColor(1) }]} values={[g.payments.map((p) => p.amount), g.payments.map((p) => p.received)]} format={moneyCompact} />
      </ChartCard>
    </>
  )
}

function Settlement({ w, act, g }: GroupProps) {
  const total = owed(g)
  const nights = pickedUp(g) * g.nights
  if (g.status !== 'actualized' && g.status !== 'closed') return <EmptyState title="After the event">Finance sends the final invoice once the event has taken place.</EmptyState>
  return (
    <>
      <Panel title="Final account">
        <FactGrid className="grid-cols-2 lg:grid-cols-4" facts={[['Invoice', g.invoice?.number ?? 'Not issued'], ['Final invoice', g.invoice ? money(g.invoice.amount) : 'Not issued'], ['Total paid', money(received(g))], ['Production record', g.status === 'closed' ? (nights ? `PROD-${g.code.slice(4)}, ${count(nights)} room nights` : 'No room nights') : 'On closing'], ['Client feedback', g.feedback || 'Not recorded']]} />
      </Panel>
      {g.status === 'actualized' && !g.invoice && w.may('invoiceGroup') && (
        <Panel title="Issue the final invoice">
          <CommandForm act={act} command="invoiceGroup" submit="Save invoice" done="Invoice saved" fields={[{ name: 'number', label: 'Invoice number' }, { name: 'amount', label: 'Final amount', type: 'number', value: total }]} input={(v) => ({ id: g.id, number: v.text('number'), amount: v.num('amount') })} />
        </Panel>
      )}
      {g.status === 'actualized' && g.invoice && w.may('closeGroup') && (
        <Panel title="Close the group">
          {received(g) < g.invoice.amount && <p className="mb-4 rounded-panel bg-warning-soft p-3 text-sm">{money(g.invoice.amount - received(g))} is still open. Schedule and record it on Deposits first.</p>}
          <CommandForm act={act} command="closeGroup" submit="Close group" done="Group closed" fields={[{ name: 'feedback', label: 'What the client said', type: 'textarea' }]} input={(v) => ({ id: g.id, feedback: v.text('feedback') })} />
        </Panel>
      )}
    </>
  )
}
