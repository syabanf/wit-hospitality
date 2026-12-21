import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { EnquiryView } from '@/application/enquiries'
import type { SalesWorkspace } from '@/application/sales'
import { isOwnerEnquiry } from '@/domain/enquiry'
import { ACCOUNT_STATUS } from '@/domain/sales/model'
import type { LeadInput } from '@/domain/sales/commands'
import { fullDay } from '@/lib/dates'
import { plural } from '@/lib/format'
import { useAccess } from '../../hooks/useAccess'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { FormValues } from './formValues'
import { CommandForm, NotYours, SalesPage } from './kit'
import { leadFields, readLead } from './leadForm'
import type { SalesAct } from './useSales'

type Duplicate = Awaited<ReturnType<ReturnType<typeof useServices>['sales']['duplicates']>>[number]

/** What a website request already tells about the lead. */
const fromEnquiry = (e: EnquiryView): Partial<LeadInput> => ({
  name: e.name, contactName: e.name, contactPosition: isOwnerEnquiry(e) ? 'Villa owner' : 'Guest', segment: isOwnerEnquiry(e) ? 'villa_owner' : 'group', city: e.countryName, email: e.email, phone: e.whatsapp, source: 'Website', villaId: e.villaId,
  enquiry: isOwnerEnquiry(e) ? e.note : `${plural(e.guests, 'guest')}, ${fullDay(e.checkIn)} to ${fullDay(e.checkOut)}. ${e.note}`,
})

/** S05: a new lead, checked against every account before it is saved. */
export default function NewAccountPage() {
  const [params] = useSearchParams()
  const { enquiries } = useServices()
  const enquiryId = params.get('enquiry')
  const enquiry = useResource(`sales.lead-from:${enquiryId}`, async () => (enquiryId ? ((await enquiries.list()).list.find((e) => e.id === enquiryId) ?? null) : null))
  return (
    <>
      <PageBar fallback="/sales/accounts" label="Accounts" />
      <Gate resource={enquiry} what="enquiry" back={{ to: '/sales/accounts', label: 'Back to accounts' }}>
        {(e) => <SalesPage>{(w, act) => (w.may('createLead') ? <LeadForm w={w} act={act} enquiry={e} /> : <NotYours action="records leads" />)}</SalesPage>}
      </Gate>
    </>
  )
}

function LeadForm({ w, act, enquiry }: { w: SalesWorkspace; act: SalesAct; enquiry: EnquiryView | null }) {
  const { sales, enquiries } = useServices()
  const { can } = useAccess()
  const navigate = useNavigate()
  const [found, setFound] = useState<{ list: Duplicate[]; form: HTMLFormElement } | null>(null)
  const [checked, setChecked] = useState('')
  const [mergeWith, setMergeWith] = useState<string | null>(null)

  /** Checks while they fill the form in, once per distinct name, NPWP, email and phone. */
  async function check(form: HTMLFormElement) {
    const v = new FormValues(new FormData(form))
    const probe = { name: v.text('name'), npwp: v.text('npwp'), email: v.text('email'), phone: v.text('phone') }
    const key = JSON.stringify(probe)
    if (key === checked) return
    setChecked(key)
    setFound({ list: await sales.duplicates(probe), form })
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card onBlur={(e) => { const form = (e.target as HTMLElement).closest('form'); if (form) void check(form) }}>
        <CommandForm
          act={act}
          command="createLead"
          submit="Save lead"
          done="Lead saved"
          fields={leadFields(w, enquiry ? fromEnquiry(enquiry) : {})}
          input={readLead}
          onDone={async (r) => {
            if (enquiry && can('booking', 'edit') && enquiry.status === 'new') await enquiries.setStatus(enquiry.id, 'contacted', `Lead ${r.code}`)
            const twin = found?.list.find((d) => d.id === mergeWith)
            if (twin) await act.run('requestMerge', { accountId: r.id, otherId: twin.id, reason: `Same ${twin.match.join(', ')}` }, 'Merge request sent')
            navigate(`/sales/accounts/${r.id}`, { replace: true })
          }}
        />
      </Card>
      <Card aria-live="polite" className="self-start">
        <h2 className="text-lg font-semibold tracking-tight">Already on file?</h2>
        {!found || found.list.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{found ? 'No account shares this name, NPWP, email or phone.' : 'We compare the name, NPWP, email and phone with every account when you leave a field.'}</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {found.list.map((d) => (
              <li key={d.id} className="rounded-panel bg-warning-soft p-3 text-sm">
                <p className="font-medium">{d.name}</p>
                <p className="text-xs text-body">
                  {d.code} · owned by {d.owner} · same {d.match.join(', ')}
                </p>
                <p className="mt-1 text-xs text-body">
                  {w.villaName(d.villaId)} · {ACCOUNT_STATUS.map[d.status]} · {d.lastActivity ? `last activity ${fullDay(d.lastActivity)}` : 'no activity yet'}
                </p>
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs font-medium">
                  <input type="checkbox" checked={mergeWith === d.id} onChange={(e) => setMergeWith(e.target.checked ? d.id : null)} className="size-4 accent-(--color-accent-strong)" />
                  Ask a manager to merge the two after I save
                </label>
                {w.accounts.some((a) => a.id === d.id) && (
                  <Button size="sm" variant="card" className="mt-2" onClick={() => navigate(`/sales/accounts/${d.id}`)}>
                    Open it
                  </Button>
                )}
              </li>
            ))}
            <li className="text-xs text-muted">You can still save the lead. Only a Sales Manager merges accounts.</li>
          </ul>
        )}
      </Card>
    </div>
  )
}
