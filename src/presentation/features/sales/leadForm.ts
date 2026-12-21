import type { SalesWorkspace } from '@/application/sales'
import type { LeadInput } from '@/domain/sales/commands'
import type { SalesSegment } from '@/domain/sales/model'
import type { FormField, FormValues } from './formValues'
import { masterOptions, segmentOptions } from './recordFields'
import { ownerOptions, villaOptions } from './useSales'

/** The lead form's fields; the campaign hand-off asks for the same. */
export function leadFields(w: SalesWorkspace, from: Partial<LeadInput> = {}): FormField[] {
  return [
    { name: 'name', label: 'Company name', value: from.name },
    { name: 'segment', label: 'Account type', type: 'select', options: segmentOptions(w), value: from.segment ?? 'corporate' },
    { name: 'city', label: 'City', value: from.city },
    { name: 'npwp', label: 'NPWP', hint: 'Leave empty when they have not sent it.', value: from.npwp },
    { name: 'contactName', label: 'Contact name', value: from.contactName },
    { name: 'contactPosition', label: 'Position', value: from.contactPosition },
    { name: 'email', label: 'Email', type: 'email', hint: 'Email or phone, one of the two.', value: from.email },
    { name: 'phone', label: 'Phone', type: 'tel', value: from.phone },
    { name: 'birthday', label: 'Birthday', type: 'date' },
    { name: 'source', label: 'Lead source', type: 'select', options: [{ value: '', label: 'Pick one' }, ...masterOptions(w, 'source', from.source)], value: from.source },
    { name: 'villaId', label: 'Main property', type: 'select', options: villaOptions(w, 'Pick a property'), value: from.villaId },
    ...(w.me.position === 'sales_executive' ? [] : [{ name: 'ownerId', label: 'Owner', type: 'select' as const, options: ownerOptions(w, 'Assign later') }]),
    { name: 'enquiry', label: 'First enquiry', type: 'textarea', value: from.enquiry },
  ]
}
export const readLead = (v: FormValues): LeadInput => ({ name: v.text('name'), segment: v.pick<SalesSegment>('segment'), city: v.text('city'), npwp: v.text('npwp'), ownerId: v.text('ownerId') || null, source: v.text('source'), villaId: v.text('villaId'), contactName: v.text('contactName'), contactPosition: v.text('contactPosition'), email: v.text('email'), phone: v.text('phone'), birthday: v.text('birthday') || null, enquiry: v.text('enquiry') })
