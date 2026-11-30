import { useId, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, Minus, Plus } from 'lucide-react'
import { MAX_PARTY, type EnquiryInput, type EnquiryTopic } from '@/domain/enquiry'
import { COUNTRY_OPTIONS } from '@/domain/guest'
import { addDays, daysBetween } from '@/lib/dates'
import { plural } from '@/lib/format'
import { useServices } from '../../hooks/useServices'
import { fieldErrors } from '../../ui/fieldErrors'
import { button } from './buttons'

export interface EnquiryOptions {
  today: string
  villas: ReadonlyArray<{ id: string; name: string }>
  roomTypes: ReadonlyArray<{ id: string; villaId: string; name: string; sleeps: number }>
}

/** Where the thanks page reads what was sent: the reference and stay only, never the guest's details. */
export interface EnquirySent {
  topic: EnquiryTopic
  number: string
  villaName: string
  checkIn: string
  checkOut: string
  firstName: string
}

function Row({ id, label, error, required, hint, children, className }: { id: string; label: string; error?: string; required?: boolean; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="s-flabel">
        {label}
        {required && (
          <span aria-hidden className="s-req">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-(--s-red)">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-(--s-muted)">{hint}</p>
      )}
    </div>
  )
}

const STEPPER = 'grid size-12 shrink-0 place-items-center rounded-full border border-(--s-line-strong) text-(--s-ink) transition-colors hover:bg-(--s-raised) disabled:opacity-40'

/** A numbered part of the form: the number in an ink dot, a title and one line on what it asks. */
function Part({ n, title, lead, children }: { n: number; title: string; lead: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-(--s-line) pt-7 first-of-type:border-t-0 first-of-type:pt-0">
      <legend className="float-left mb-5 flex w-full items-start gap-3">
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-(--s-ink) text-xs font-semibold text-white">
          {n}
        </span>
        <span>
          <span className="block text-lg font-semibold tracking-tight text-(--s-ink)">{title}</span>
          <span className="block text-sm text-(--s-muted)">{lead}</span>
        </span>
      </legend>
      <div className="clear-left grid gap-x-5 gap-y-5 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}

/**
 * The request to book: contact, dates, party and villa. It creates a web enquiry the team answers.
 * With `chooseTopic` the guest can switch to a villa owner's note, which asks for no dates or villa.
 */
export function EnquiryForm({ options, initial, chooseTopic = false }: { options: EnquiryOptions; initial?: Partial<EnquiryInput>; chooseTopic?: boolean }) {
  const { site } = useServices()
  const navigate = useNavigate()
  const id = useId()
  const [v, setV] = useState<EnquiryInput>({
    name: '',
    email: '',
    whatsapp: '',
    country: '',
    checkIn: initial?.checkIn || addDays(options.today, 14),
    checkOut: initial?.checkOut || addDays(options.today, 17),
    guests: initial?.guests ?? 2,
    villaId: initial?.villaId ?? options.villas[0]?.id ?? '',
    groupId: initial?.groupId ?? null,
    note: '',
    topic: initial?.topic ?? 'stay',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<EnquiryInput>) => setV((x) => ({ ...x, ...patch }))
  const owner = v.topic === 'owner'
  const types = options.roomTypes.filter((t) => t.villaId === v.villaId)
  // A chosen room type caps the party at what its room sleeps; without one the team may offer several rooms.
  const maxGuests = Math.min(MAX_PARTY, types.find((t) => t.id === v.groupId)?.sleeps || MAX_PARTY)
  const field = (name: keyof EnquiryInput) => ({ id: `${id}-${name}`, 'aria-invalid': errors[name] ? true : undefined, 'aria-describedby': errors[name] ? `${id}-${name}-error` : undefined })

  async function send(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      const receipt = await site.enquire(v)
      const sent: EnquirySent = { ...receipt, topic: v.topic ?? 'stay', firstName: v.name.trim().split(/\s+/)[0] ?? '' }
      navigate('/stay/thanks', { state: sent })
    } catch (error) {
      setErrors(fieldErrors(error))
      setBusy(false)
    }
  }

  const nights = daysBetween(v.checkIn, v.checkOut)
  const guests = Math.min(v.guests, maxGuests)

  return (
    <form onSubmit={send} noValidate className="space-y-7 rounded-[28px] bg-(--s-card) p-5 shadow-[0_30px_60px_-36px_rgb(16_17_18/0.35)] sm:p-8" aria-label={owner ? 'Talk to us about your property' : 'Request to book'}>
      {chooseTopic && (
        <div role="radiogroup" aria-label="I am writing about" className="grid grid-cols-2 gap-1 rounded-full bg-(--s-raised) p-1">
          {(
            [
              { value: 'stay', label: 'A stay' },
              { value: 'owner', label: 'My property' },
            ] as const
          ).map((t) => (
            <label key={t.value} className="flex min-h-11 cursor-pointer items-center justify-center rounded-full px-3 text-center text-sm font-semibold text-(--s-muted) transition-colors hover:text-(--s-ink) has-[:checked]:bg-(--s-ink) has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-(--s-red-mark)">
              <input type="radio" name={`${id}-topic`} value={t.value} checked={v.topic === t.value} onChange={() => set({ topic: t.value })} className="sr-only" />
              {t.label}
            </label>
          ))}
        </div>
      )}
      {!owner && (
        <Part n={1} title="Your stay" lead="Dates, property and how many of you are coming.">
          <Row id={`${id}-checkIn`} label="Check-in" error={errors.checkIn} required>
            <input {...field('checkIn')} type="date" className="s-field" min={options.today} value={v.checkIn} onChange={(e) => set({ checkIn: e.target.value, checkOut: v.checkOut > e.target.value ? v.checkOut : addDays(e.target.value, 3) })} required />
          </Row>
          <Row id={`${id}-checkOut`} label="Check-out" error={errors.checkOut} required hint={nights > 0 ? plural(nights, 'night') : undefined}>
            <input {...field('checkOut')} type="date" className="s-field" min={v.checkIn ? addDays(v.checkIn, 1) : options.today} value={v.checkOut} onChange={(e) => set({ checkOut: e.target.value })} required />
          </Row>
          <Row id={`${id}-villaId`} label="Property" error={errors.villaId}>
            <select {...field('villaId')} className="s-field" value={v.villaId} onChange={(e) => set({ villaId: e.target.value, groupId: null })}>
              {options.villas.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Row>
          <Row id={`${id}-groupId`} label="Room type" error={errors.groupId}>
            <select {...field('groupId')} className="s-field" value={v.groupId ?? ''} onChange={(e) => set({ groupId: e.target.value || null })}>
              <option value="">Any in this property</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Row>
          <Row id={`${id}-guests`} label="Guests" error={errors.guests} hint={`Up to ${plural(maxGuests, 'guest')}${v.groupId ? ' in this room type' : ''}.`}>
            <div className="flex items-center gap-2">
              <button type="button" className={STEPPER} aria-label="One guest fewer" disabled={guests <= 1} onClick={() => set({ guests: guests - 1 })}>
                <Minus aria-hidden className="size-4" />
              </button>
              <input {...field('guests')} type="number" inputMode="numeric" min={1} max={maxGuests} className="s-field text-center tabular-nums" value={guests} onChange={(e) => set({ guests: Math.max(1, Math.min(Number(e.target.value) || 1, maxGuests)) })} />
              <button type="button" className={STEPPER} aria-label="One guest more" disabled={guests >= maxGuests} onClick={() => set({ guests: guests + 1 })}>
                <Plus aria-hidden className="size-4" />
              </button>
            </div>
          </Row>
        </Part>
      )}
      <Part n={owner ? 1 : 2} title="How we reach you" lead="We reply by WhatsApp or email, usually within a few hours.">
        <Row id={`${id}-name`} label="Full name" error={errors.name} required>
          <input {...field('name')} className="s-field" autoComplete="name" value={v.name} onChange={(e) => set({ name: e.target.value })} required />
        </Row>
        <Row id={`${id}-email`} label="Email" error={errors.email} required>
          <input {...field('email')} type="email" className="s-field" autoComplete="email" placeholder="you@example.com" value={v.email} onChange={(e) => set({ email: e.target.value })} required />
        </Row>
        <Row id={`${id}-whatsapp`} label="WhatsApp" error={errors.whatsapp} required hint="With country code.">
          <input {...field('whatsapp')} type="tel" className="s-field" autoComplete="tel" placeholder="+44 7700 900 123" value={v.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} required />
        </Row>
        <Row id={`${id}-country`} label="Country" error={errors.country} required>
          <select {...field('country')} className="s-field" autoComplete="country" value={v.country} onChange={(e) => set({ country: e.target.value })} required>
            <option value="">Pick your country</option>
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Row>
      </Part>
      <Part n={owner ? 2 : 3} title={owner ? 'About your property' : 'Anything we should know'} lead={owner ? 'Where it is, how many rooms, and how it runs today.' : 'Optional. Arrival time, a celebration, an airport car.'}>
        <Row id={`${id}-note`} label={owner ? 'Your note' : 'Note'} error={errors.note} className="sm:col-span-2">
          <textarea {...field('note')} rows={owner ? 5 : 3} className="s-field resize-y" value={v.note} onChange={(e) => set({ note: e.target.value })} placeholder={owner ? 'A three-bedroom villa in Canggu, run by its owner today' : 'We land at 14:00 and it is our anniversary'} />
        </Row>
      </Part>
      {errors.form && (
        <p role="alert" className="rounded-2xl bg-(--s-red-soft) px-4 py-3 text-sm font-medium text-(--s-red)">
          {errors.form}
        </p>
      )}
      <div className="flex flex-col gap-4 border-t border-(--s-line) pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-sm text-xs text-(--s-muted)">{owner ? 'We reply by WhatsApp or email to arrange a visit. Nothing is agreed until you sign.' : 'Nothing is charged now. We hold no room until we confirm with you by WhatsApp or email.'}</p>
        <button type="submit" className={`${button({ tone: 'red' })} w-full sm:w-auto`} disabled={busy} aria-busy={busy || undefined}>
          {busy ? 'Sending' : owner ? 'Send to the owner team' : 'Send request'}
          <ArrowRight aria-hidden className="size-4" />
        </button>
      </div>
    </form>
  )
}
