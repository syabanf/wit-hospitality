import { Link, useNavigate } from 'react-router'
import { Copy, Pencil, Star } from 'lucide-react'
import type { ActionPlan, Activity, Campaign, Contact, FunctionSpace, MasterItem, Opportunity, ReportSchedule, Review, SalesAccount, SalesContract, SalesGroup } from '@/domain/sales/model'
import type { QuoteTemplate } from '@/domain/sales/quotation'
import { buttonStyles } from '../../ui/buttonStyles'
import { DeleteButton, DialogButton, EditButton, EditLink, RowButtons } from './actions'
import { CommandButton } from './kit'
import { accountFields, activityFields, campaignFields, contactFields, dealFields, groupFields, masterFields, planFields, readAccount, readActivity, readCampaign, readContact, readDeal, readGroup, readMaster, readPlan, readReview, readSchedule, readSpace, reviewFields, scheduleFields, spaceFields } from './recordFields'
import type { SalesAct } from './useSales'

/** Edit and Delete for each sales record: small in a list row, normal size on the record's page. */
interface Props<T> {
  act: SalesAct
  row: T
  /** On the record's own page: bigger buttons, and Delete returns to the list. */
  page?: boolean
}
const size = (page?: boolean) => (page ? 'md' : 'sm')
function useBack(page: boolean | undefined, to: string) {
  const navigate = useNavigate()
  return page ? () => void navigate(to, { replace: true }) : undefined
}

export function AccountActions({ act, row: a, page }: Props<SalesAccount>) {
  return (
    <RowButtons>
      <EditButton act={act} name={a.name} size={size(page)} spec={{ command: 'editAccount', current: a, fields: accountFields(act.w, a), input: (v) => ({ id: a.id, ...readAccount(v) }) }} />
      <DeleteButton act={act} name={a.name} command="deleteAccount" input={{ id: a.id }} size={size(page)} effect="The lead and its contacts leave the register." onDone={useBack(page, '/sales/accounts')} />
    </RowButtons>
  )
}

export function ContactActions({ act, row: c, accountId }: Props<Contact> & { accountId: string }) {
  return (
    <RowButtons>
      <EditButton act={act} name={c.name} spec={{ command: 'editContact', current: { id: accountId, contact: c }, fields: contactFields(c), input: (v) => ({ id: accountId, contact: { id: c.id, ...readContact(v) } }) }} />
      <DeleteButton act={act} name={c.name} command="removeContact" input={{ id: accountId, contactId: c.id }} effect="Activities keep their results and lose this contact." />
    </RowButtons>
  )
}

export function ActivityActions({ act, row: a, page }: Props<Activity>) {
  return (
    <RowButtons>
      <EditButton act={act} name={a.code} size={size(page)} spec={{ command: 'editActivity', current: a, fields: activityFields(act.w, a), input: (v) => ({ id: a.id, ...readActivity(act.w, v) }) }} />
      <DeleteButton act={act} name={a.code} command="deleteActivity" input={{ id: a.id }} size={size(page)} effect="The plan leaves the calendar." onDone={useBack(page, '/sales/activities')} />
    </RowButtons>
  )
}

export function DealActions({ act, row: o, page }: Props<Opportunity>) {
  return (
    <RowButtons>
      <EditButton act={act} name={o.name} size={size(page)} spec={{ command: 'editOpportunity', current: o, fields: dealFields(act.w, o), input: (v) => ({ id: o.id, ...readDeal(v) }) }} />
      <DeleteButton act={act} name={o.name} command="deleteOpportunity" input={{ id: o.id }} size={size(page)} effect="The deal leaves the pipeline and the forecast." onDone={useBack(page, '/sales/pipeline')} />
    </RowButtons>
  )
}

export function GroupActions({ act, row: g, page }: Props<SalesGroup>) {
  return (
    <RowButtons>
      <EditButton act={act} name={g.name} size={size(page)} spec={{ command: 'editGroup', current: g, fields: groupFields(act.w, g), input: (v) => ({ id: g.id, ...readGroup(v) }) }} />
      <DeleteButton act={act} name={g.name} command="deleteGroup" input={{ id: g.id }} size={size(page)} effect="The enquiry goes and its function spaces open again." onDone={useBack(page, '/sales/groups')} />
    </RowButtons>
  )
}

export function ContractActions({ act, row: c, page }: Props<SalesContract>) {
  return (
    <RowButtons>
      {act.w.may('editContract') &&
        (c.status === 'draft' ? (
          <EditLink to={`/sales/contracts/${c.id}/edit`} size={size(page)} />
        ) : (
          <DialogButton title={`${c.code} v${c.version} stays as signed off`} label="Edit" size={size(page)} variant={page ? 'card' : 'soft'} icon={<Pencil aria-hidden className="size-3.5" />}>
            {() => (
              <>
                <p className="text-sm">{c.status === 'active' || c.status === 'expired' ? 'Change it with an addendum or a renewal: both start a new version that goes through approval again.' : 'It is with the approvers or the client. An approver can send it back to draft.'}</p>
                <Link to={`/sales/contracts/${c.id}`} className={buttonStyles({ variant: 'accent', className: 'mt-4' })}>Open the contract</Link>
              </>
            )}
          </DialogButton>
        ))}
      <DeleteButton act={act} name={`${c.code} v${c.version}`} command="deleteContract" input={{ id: c.id }} size={size(page)} effect="The draft goes; its deal can start a new one." onDone={useBack(page, '/sales/contracts')} />
    </RowButtons>
  )
}

export function CampaignActions({ act, row: c, page }: Props<Campaign>) {
  return (
    <RowButtons>
      <EditButton act={act} name={c.name} size={size(page)} spec={{ command: 'editCampaign', current: c, fields: campaignFields(act.w, c), input: (v) => ({ id: c.id, ...readCampaign(v) }) }} />
      <DeleteButton act={act} name={c.name} command="deleteCampaign" input={{ id: c.id }} size={size(page)} effect="The plan and its approvals go." onDone={useBack(page, '/sales/campaigns')} />
    </RowButtons>
  )
}

export function ReviewActions({ act, row: r, page }: Props<Review>) {
  return (
    <RowButtons>
      <EditButton act={act} name={r.code} size={size(page)} spec={{ command: 'editReview', current: r, fields: reviewFields(act.w, r), input: (v) => ({ id: r.id, ...readReview(v) }) }} />
      <DeleteButton act={act} name={r.code} command="deleteReview" input={{ id: r.id }} size={size(page)} effect="The review leaves the scores and the reports." onDone={useBack(page, '/sales/reviews')} />
    </RowButtons>
  )
}

export function PlanActions({ act, row: p, page }: Props<ActionPlan>) {
  return (
    <RowButtons>
      <EditButton act={act} name="this action" size={size(page)} spec={{ command: 'editActionPlan', current: p, fields: planFields(act.w, p), input: (v) => ({ id: p.id, ...readPlan(v) }) }} />
      <DeleteButton act={act} name="this action" command="deleteActionPlan" input={{ id: p.id }} size={size(page)} effect={`“${p.action}” leaves the list.`} onDone={useBack(page, '/sales/action-plans')} />
    </RowButtons>
  )
}

export function ScheduleActions({ act, row: x, page }: Props<ReportSchedule>) {
  return (
    <RowButtons>
      <EditButton act={act} name={`the ${x.report} schedule`} size={size(page)} spec={{ command: 'editSchedule', current: x, fields: scheduleFields(act.w, x), input: (v) => ({ id: x.id, ...readSchedule(v) }) }} />
      <DeleteButton act={act} name={`the ${x.report} schedule`} command="deleteSchedule" input={{ id: x.id }} size={size(page)} effect="Its delivery history goes with it." onDone={useBack(page, '/sales/schedules')} />
    </RowButtons>
  )
}

export function TemplateActions({ act, row: t, page }: Props<QuoteTemplate>) {
  const back = useBack(page, '/sales/templates')
  if (!act.w.may('saveTemplate')) return null
  return (
    <RowButtons>
      {!t.isDefault && <CommandButton act={act} command="setDefaultTemplate" id={t.id} input={{ id: t.id }} done="Default changed" variant={page ? 'card' : 'soft'} size={size(page)}><Star aria-hidden className="size-3.5" /> Make default</CommandButton>}
      <Link to={`/sales/templates/new?from=${t.id}`} className={buttonStyles({ variant: page ? 'card' : 'soft', size: size(page) })}><Copy aria-hidden className="size-3.5" /> Copy</Link>
      <EditLink to={`/sales/templates/${t.id}/edit`} size={size(page)} />
      <DeleteButton act={act} name={t.name} command="deleteTemplate" input={{ id: t.id }} size={size(page)} effect="Quotations sent with it keep their own copy." onDone={back} />
    </RowButtons>
  )
}

export function SpaceActions({ act, row: x, page }: Props<FunctionSpace>) {
  return (
    <RowButtons>
      <EditButton act={act} name={x.name} size={size(page)} spec={{ command: 'saveSpace', current: x, fields: spaceFields(act.w, x), input: (v) => readSpace(v, x.id) }} />
      <DeleteButton act={act} name={x.name} command="deleteSpace" input={{ id: x.id }} size={size(page)} onDone={useBack(page, '/sales/settings?tab=spaces')} />
    </RowButtons>
  )
}

export function MasterActions({ act, row: m, page }: Props<MasterItem>) {
  return (
    <RowButtons>
      <EditButton act={act} name={m.label} size={size(page)} spec={{ command: 'saveMaster', current: m, fields: masterFields(act.w, m.kind, m), input: (v) => readMaster(v, m.kind, m.id) }} />
      <DeleteButton act={act} name={m.label} command="deleteMaster" input={{ id: m.id }} size={size(page)} onDone={useBack(page, `/sales/settings?tab=${m.kind}`)} />
    </RowButtons>
  )
}
