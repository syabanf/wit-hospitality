import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ROLE_LABEL, ROLES, type Role, type User, type UserInput, type UserStatus } from '@/domain/access'
import type { Employee } from '@/domain/hr'
import type { Catalog } from '@/domain/property'
import { fullDay } from '@/lib/dates'
import { useAccess } from '../../hooks/useAccess'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { StatusPill } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { CheckboxGrid } from '../../ui/CheckboxGrid'
import { Input, Select } from '../../ui/Field'
import { fieldErrors } from '../../ui/fieldErrors'
import { Field } from '../../ui/Form'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import { STATUS_LABEL, STATUS_TONE, STATUSES } from './tones'

interface UserFormProps {
  initial?: User
  catalog: Catalog
  employees: readonly Employee[]
  save: (input: UserInput) => Promise<unknown>
  onDone: () => void
  onCancel: () => void
}

function UserForm({ initial, catalog, employees, save, onDone, onCancel }: UserFormProps) {
  const [locationIds, setLocationIds] = useState<string[]>([...(initial?.locationIds ?? [])])
  const [villaIds, setVillaIds] = useState<string[]>([...(initial?.villaIds ?? [])])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setSaving(true)
    setErrors({})
    try {
      await save({
        name: String(f.get('name') ?? ''),
        email: String(f.get('email') ?? '').trim(),
        role: f.get('role') as Role,
        status: f.get('status') as UserStatus,
        locationIds,
        villaIds,
        employeeId: String(f.get('employeeId') ?? '') || null,
      })
      onDone()
    } catch (error) {
      setErrors(fieldErrors(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card as="div" aria-label={initial ? `Edit ${initial.name}` : 'New login'}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <p className="text-lg font-semibold tracking-tight">{initial ? `Edit ${initial.name}` : 'New login'}</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="u-name" error={errors.name}>
            <Input id="u-name" name="name" defaultValue={initial?.name} placeholder="Full name" />
          </Field>
          <Field label="Email" htmlFor="u-email" error={errors.email}>
            <Input id="u-email" name="email" type="email" defaultValue={initial?.email} placeholder="name@balivillas.id" />
          </Field>
          <Field label="Role" htmlFor="u-role" error={errors.role}>
            <Select id="u-role" name="role" className="w-full" defaultValue={initial?.role ?? 'staff'} options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
          </Field>
          <Field label="Status" htmlFor="u-status">
            <Select id="u-status" name="status" className="w-full" defaultValue={initial?.status ?? 'active'} options={STATUSES} />
          </Field>
          <Field label="Linked employee" htmlFor="u-emp" hint="Gives the login an employee area with its own attendance, payslips and requests" className="sm:col-span-2">
            <Select id="u-emp" name="employeeId" className="w-full" defaultValue={initial?.employeeId ?? ''} options={[{ value: '', label: 'Not an employee' }, ...employees.map((e) => ({ value: e.id, label: `${e.code} · ${e.name}` }))]} />
          </Field>
          <Field label="Locations" hint="Leave empty for every location" className="sm:col-span-2">
            <CheckboxGrid name="locationIds" options={catalog.locations.map((l) => ({ id: l.id, label: l.name }))} selected={locationIds} onChange={setLocationIds} />
          </Field>
          <Field label="Villas" hint="Narrows further than the locations; leave empty for every villa inside them" className="sm:col-span-2">
            <CheckboxGrid name="villaIds" options={catalog.villas.map((v) => ({ id: v.id, label: v.name }))} selected={villaIds} onChange={setVillaIds} />
          </Field>
        </div>
        {errors.form && (
          <p role="alert" className="text-xs font-medium text-danger">
            {errors.form}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" variant="accent" loading={saving}>
            {initial ? 'Save login' : 'Add login'}
          </Button>
          <Button variant="soft" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  )
}

/** One login: who it is, what it sees, and the form that changes it. */
export default function UserPage() {
  const { access } = useServices()
  const { can } = useAccess()
  const resource = useResource('access.users', () => access.users())
  const bar = { fallback: '/access/users', label: 'Users' }
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  return (
    <Gate resource={resource} what="login" back={{ to: bar.fallback, label: 'Back to users' }}>
      {(d) => {
        const u = d.users.find((x) => x.id === id)
        if (id && !u) return <><PageBar {...bar} /><Missing what="login" /></>
        return (
          <RecordPage
            {...bar}
            title={u?.name}
            tag={u && <StatusPill tone={STATUS_TONE[u.status]}>{STATUS_LABEL[u.status]}</StatusPill>}
            facts={u && [
              ['Email', <span key="email" className="break-all">{u.email}</span>],
              ['Role', ROLE_LABEL[u.role]],
              ['Sees', u.scope],
              ['Employee', u.employee ? <Link key="employee" to={`/hr/employees/${u.employee.id}`} className="text-accent-text hover:underline">{u.employee.code}</Link> : 'Not an employee'],
              ['Last sign-in', u.lastLoginOn ? fullDay(u.lastLoginOn) : 'Never'],
            ]}
          >
            {can('access', u ? 'edit' : 'create') && (
              <UserForm
                initial={u}
                catalog={d.catalog}
                employees={d.employees}
                save={(input) => (u ? access.updateUser(u.id, input) : access.createUser(input))}
                onDone={() => saved(u ? { title: `Saved ${u.name}` } : { title: 'Added the login', description: 'The first password is welcome123; ask them to change it in Settings.' })}
                onCancel={back}
              />
            )}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
