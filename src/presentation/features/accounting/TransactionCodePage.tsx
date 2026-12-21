import { useState, type FormEvent } from 'react'
import { CODE_KIND_LABEL, CODE_KINDS, DEPARTMENT_LABEL, DEPARTMENTS, type CodeKind, type Department, type TransactionCode } from '@/domain/transactionCode'
import { money } from '@/lib/format'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Input, Select } from '../../ui/Field'
import { Field } from '../../ui/Form'
import { fieldErrors } from '../../ui/fieldErrors'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'

type Data = Awaited<ReturnType<ReturnType<typeof useServices>['accounting']['transactionCodes']>>

function CodeForm({ initial, accounts, onDone, onCancel }: { initial?: TransactionCode; accounts: Data['accounts']; onDone: (code: string) => void; onCancel: () => void }) {
  const { accounting } = useServices()
  const [kind, setKind] = useState<CodeKind>(initial?.kind ?? 'charge')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setSaving(true)
    setErrors({})
    try {
      const saved = await accounting.saveTransactionCode(initial?.id ?? null, {
        code: String(f.get('code') ?? ''),
        name: String(f.get('name') ?? ''),
        kind,
        department: f.get('department') as Department,
        accountId: kind === 'payment' ? null : String(f.get('accountId') ?? ''),
        active: initial?.active ?? true,
      })
      onDone(saved.code)
    } catch (error) {
      setErrors(fieldErrors(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card as="div" aria-label={initial ? `Edit ${initial.code}` : 'New transaction code'}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <p className="text-lg font-semibold tracking-tight">{initial ? `Edit ${initial.code}` : 'New transaction code'}</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
          <Field label="Code" htmlFor="tc-code" error={errors.code}>
            <Input id="tc-code" name="code" defaultValue={initial?.code} placeholder="BIKE" className="font-mono uppercase" />
          </Field>
          <Field label="Name" htmlFor="tc-name" error={errors.name}>
            <Input id="tc-name" name="name" defaultValue={initial?.name} placeholder="Scooter rental" />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Kind" htmlFor="tc-kind" error={errors.kind}>
            <Select id="tc-kind" className="w-full" value={kind} disabled={initial?.kind === 'payment'} onChange={(e) => setKind(e.target.value as CodeKind)} options={CODE_KINDS.map((k) => ({ value: k, label: CODE_KIND_LABEL[k] }))} />
          </Field>
          <Field label="Department" htmlFor="tc-department" error={errors.department}>
            <Select id="tc-department" name="department" className="w-full" defaultValue={initial?.department ?? 'extras'} options={DEPARTMENTS.map((d) => ({ value: d, label: DEPARTMENT_LABEL[d] }))} />
          </Field>
          <Field label="Revenue account" htmlFor="tc-account" error={errors.accountId} hint={kind === 'payment' ? 'A payment books by its cash entry.' : 'Postings from now on book here.'}>
            <Select id="tc-account" name="accountId" className="w-full" disabled={kind === 'payment'} defaultValue={initial?.accountId ?? accounts[0]?.id} options={accounts.map((a) => ({ value: a.id, label: `${a.code} ${a.name}` }))} />
          </Field>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="accent" loading={saving}>
            {initial ? 'Save code' : 'Add code'}
          </Button>
          <Button variant="soft" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  )
}

/** One transaction code: where it books, what it earned, and the form that changes it. */
export default function TransactionCodePage() {
  const { accounting } = useServices()
  const { can } = useAccess()
  const resource = useResource('accounting.transactionCodes', () => accounting.transactionCodes())
  const bar = { fallback: '/accounting/transaction-codes', label: 'Transaction codes' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="code" back={{ to: bar.fallback, label: 'Back to the codes' }}>
      {(d) => {
        const c = d.codes.find((x) => x.id === id)
        if (id && !c) return <><PageBar {...bar} /><Missing what="transaction code" /></>
        return (
          <RecordPage
            {...bar}
            title={c && `${c.code} ${c.name}`}
            tag={c && <StatusPill tone={c.active ? 'success' : 'neutral'}>{c.active ? 'Active' : 'Inactive'}</StatusPill>}
            facts={c && [
              ['Kind', CODE_KIND_LABEL[c.kind]],
              ['Department', DEPARTMENT_LABEL[c.department]],
              ['Books to', c.account ? `${c.account.code} ${c.account.name}` : 'Its cash entry'],
              ...(c.kind === 'payment' ? [] : [['Revenue this year', money(c.revenue)] as const]),
            ]}
          >
            {can('finance', 'edit') && <CodeForm initial={c} accounts={d.accounts} onDone={(code) => saved({ title: c ? `Saved ${code}` : `Added ${code}`, description: 'Postings from now on use it; posted journals stay as they are.' })} onCancel={back} />}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
