import type { ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ROLE_LABEL } from '@/domain/access'
import { KIND_LABEL } from '@/domain/finance'
import { money } from '@/lib/format'
import { useRecordForm } from '../../hooks/useRecordForm'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Tag } from '../../ui/Badge'
import { buttonStyles } from '../../ui/buttonStyles'
import { Gate } from '../../ui/Gate'
import { PageBar } from '../../ui/PageBar'
import { RecordPage } from '../../ui/RecordPage'
import { Missing } from '../../ui/States'
import type { ToastInput } from '../../ui/useToast'
import { AirbnbAccountForm, ListingForm } from '../airbnb/forms'
import { AccountForm } from '../finance/AccountForm'
import { GroupForm, LocationForm, UnitForm, VillaForm } from '../property/forms'
import { useUnitToast } from '../property/unitToast'
import { masterPageFor } from './pages'
import { RuleForm } from './RuleForm'

interface View {
  /** Missing when the id matches nothing; a new record has no title. */
  found: boolean
  title?: string
  tag?: ReactNode
  facts?: ReadonlyArray<readonly [string, ReactNode]>
  /** The page that shows this record at work: its bookings, balance or nights. */
  record?: { to: string; label: string }
  form?: ReactNode
}

/** One record of a master table: its facts and the form that changes it, or an empty form to add one. */
export default function MasterRecordPage() {
  const { master, property, airbnb, finance } = useServices()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const page = masterPageFor(pathname)
  const bar = { fallback: (pathname.startsWith('/master') && page?.to) || `/${pathname.split('/')[1]}`, label: page?.label ?? 'Master data' }
  const resource = useResource('master.all', () => master.all())
  const { id, back, saved } = useRecordForm(bar.fallback, resource.reload)
  const unitToast = useUnitToast()
  const done = (note: string | ToastInput) => saved(typeof note === 'string' ? { title: note } : note)

  return (
    <Gate resource={resource} what="record" back={{ to: bar.fallback, label: `Back to ${bar.label.toLowerCase()}` }}>
      {(d) => {
        const cat = d.catalog
        const villaId = params.get('villa') ?? cat.villas[0]?.id ?? ''
        const villaName = (v: string) => cat.villas.find((x) => x.id === v)?.name ?? v
        const view = (): View => {
          switch (page?.kind) {
            case 'locations': {
              const row = cat.locations.find((l) => l.id === id)
              const villas = cat.villas.filter((v) => v.locationId === id)
              return {
                found: !!row,
                title: row?.name,
                facts: row && [['Area', row.area], ['Villas', villas.length ? villas.map((v) => <Link key={v.id} to={`/property/villas/${v.id}`} className="block text-accent-text hover:underline">{v.name}</Link>) : 'None'], ['Units', cat.units.filter((u) => villas.some((v) => v.id === u.villaId)).length]],
                record: row && { to: `/property?location=${row.id}`, label: 'Open on Property' },
                form: <LocationForm initial={row} save={(i) => (row ? property.updateLocation(row.id, i) : property.createLocation(i))} onDone={() => done(row ? `Saved ${row.name}` : 'Added the location')} onCancel={back} />,
              }
            }
            case 'villas': {
              const row = cat.villas.find((v) => v.id === id)
              return {
                found: !!row,
                title: row?.name,
                facts: row && [['Code', row.code], ['Location', cat.location(row.locationId).name], ['Units', cat.units.filter((u) => u.villaId === row.id).length]],
                record: row && { to: `/property/villas/${row.id}`, label: 'Open the villa' },
                form: <VillaForm initial={row} catalog={cat} locationId={params.get('location') ?? undefined} save={(i) => (row ? property.updateVilla(row.id, i) : property.createVilla(i))} onDone={() => done(row ? `Saved ${row.name}` : 'Added the villa')} onCancel={back} />,
              }
            }
            case 'groups': {
              const row = cat.groups.find((g) => g.id === id)
              return {
                found: !!row,
                title: row?.name,
                facts: row && [['Villa', villaName(row.villaId)], ['Units', cat.units.filter((u) => u.groupId === row.id).map((u) => u.code).join(', ') || 'None'], ['Interchangeable', row.interchangeable ? 'Yes' : 'Fixed']],
                record: row && { to: `/property/room-types/${row.id}`, label: 'Open the room type' },
                form: <GroupForm initial={row} villaId={row?.villaId ?? villaId} operation={cat.villas.find((v) => v.id === (row?.villaId ?? villaId))?.operation ?? 'villa'} save={(i) => (row ? property.updateGroup(row.id, i) : property.createGroup(i))} onDone={() => done(row ? `Saved ${row.name}` : { title: 'Added the room type', description: 'The first unit you add to it starts its rate plan from the base price.' })} onCancel={back} />,
              }
            }
            case 'units': {
              const row = cat.units.find((u) => u.id === id)
              const villa = cat.villas.find((v) => v.id === (row?.villaId ?? villaId))
              return {
                found: !!row,
                title: row && `${row.code}, ${row.name}`,
                facts: row && [['Villa', villaName(row.villaId)], ['Room type', row.groupId ? cat.group(row.groupId).name : 'None'], ['Rate', money(row.nightlyRate)]],
                record: row && { to: `/property/units/${row.id}`, label: 'Open the unit' },
                form: villa && <UnitForm initial={row} villa={villa} groups={cat.groups.filter((g) => g.villaId === villa.id)} save={(i) => (row ? property.updateUnit(row.id, i) : property.createUnit(i))} onDone={(unit) => done(unitToast(row ? `Saved ${row.code}` : 'Added the unit', unit))} onCancel={back} />,
              }
            }
            case 'airbnb': {
              const row = d.accounts.find((a) => a.id === id)
              return {
                found: !!row,
                title: row?.name,
                tag: row && <Tag tone={row.status === 'active' ? 'success' : 'neutral'}>{row.status === 'active' ? 'Active' : 'Paused'}</Tag>,
                facts: row && [['Email', <span key="email" className="break-all">{row.email}</span>], ['Listings', d.listings.filter((l) => l.accountId === row.id).length]],
                record: row && { to: `/airbnb/accounts/${row.id}`, label: 'Open the account' },
                form: <AirbnbAccountForm initial={row} save={(i) => (row ? airbnb.updateAccount(row.id, i) : airbnb.createAccount(i))} onDone={() => done(row ? `Saved ${row.name}` : 'Added the account')} onCancel={back} />,
              }
            }
            case 'listings': {
              const row = d.listings.find((l) => l.id === id)
              return {
                found: !!row,
                title: row?.title,
                facts: row && [['Unit', cat.unit(row.unitId).code], ['Account', d.accounts.find((a) => a.id === row.accountId)?.name ?? 'None'], ['Airbnb id', row.airbnbId]],
                record: row && { to: `/airbnb/listings/${row.id}`, label: 'Open the listing' },
                form: <ListingForm initial={row} catalog={cat} accountId={params.get('account') ?? undefined} accounts={d.accounts} listings={d.listings} save={(i) => (row ? airbnb.updateListing(row.id, i) : airbnb.createListing(i))} onDone={() => done(row ? 'Saved the listing' : 'Added the listing')} onCancel={back} />,
              }
            }
            case 'cash': {
              const row = d.cashAccounts.find((a) => a.id === id)
              return {
                found: !!row,
                title: row?.name,
                facts: row && [['Kind', row.kind === 'bank' ? 'Bank' : 'Cashbox'], ['Location', row.locationId ? cat.location(row.locationId).name : 'All locations'], ['Opening balance', money(row.openingBalance)]],
                record: row && { to: `/finance/accounts/${row.id}`, label: 'Open the account' },
                form: <AccountForm initial={row} locations={cat.locations} today={d.today} save={(i) => (row ? finance.updateAccount(row.id, i) : finance.createAccount(i))} onDone={() => done(row ? `Saved ${row.name}` : 'Opened the account')} onCancel={back} />,
              }
            }
            case 'rules': {
              const row = d.rules.find((r) => r.id === id)
              return {
                found: !!row,
                title: row?.name,
                tag: row && <Tag tone={row.active ? 'success' : 'neutral'}>{row.active ? 'Active' : 'Off'}</Tag>,
                facts: row && [['Applies to', row.kind === 'all' ? 'In and out' : KIND_LABEL[row.kind]], ['Villa', row.villaId ? villaName(row.villaId) : 'Every villa'], ['From amount', money(row.minAmount)], ['Chain', row.levels.map((l) => ROLE_LABEL[l]).join(', then ')]],
                record: row && { to: '/approvals', label: 'Open approvals' },
                form: <RuleForm initial={row} villas={cat.villas} save={(i) => (row ? finance.updateRule(row.id, i) : finance.createRule(i))} onDone={() => done(row ? `Saved ${row.name}` : 'Added the rule')} onCancel={back} />,
              }
            }
            case 'shifts': {
              const row = d.shifts.find((s) => s.id === id)
              return { found: !!row, title: row?.name, facts: row && [['Starts', row.start], ['Ends', row.end]], record: { to: '/hr/roster', label: 'Open the roster' } }
            }
            default:
              return { found: false }
          }
        }
        const v = view()
        if (id && !v.found) return <><PageBar {...bar} /><Missing what="record" /></>
        return (
          <RecordPage {...bar} title={v.title} tag={v.tag} facts={v.facts} actions={v.record && <Link to={v.record.to} className={buttonStyles({ variant: 'card' })}>{v.record.label}</Link>}>
            {v.form}
          </RecordPage>
        )
      }}
    </Gate>
  )
}
