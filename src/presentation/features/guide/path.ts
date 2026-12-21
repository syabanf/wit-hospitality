import { guideFlow } from '@/application/guide'
import { GUIDE_CLICKS, clickParts } from '@/application/guideClicks'
import { locate, NAV_SECTIONS, SETTINGS_ITEM } from '../../layouts/dashboard/nav'
import type { Walkthrough } from './useWalkthrough'

export const linesOf = (at: Pick<Walkthrough, 'flow' | 'step'>): readonly string[] => GUIDE_CLICKS[at.flow]?.[at.step] ?? []

const MENU = /\bin the menu\b/i
const NAV = [...NAV_SECTIONS.flatMap((s) => s.items.map((item) => ({ section: s.label, label: item.label, to: item.to }))), { section: '', label: SETTINGS_ITEM.label, to: SETTINGS_ITEM.to }]

/** The page a line sends the reader to through the menu: the first menu item the line says to click. */
export function menuPage(line: string): string | null {
  if (!MENU.test(line)) return null
  const parts = clickParts(line)
  const labels = parts.filter((p) => p.label).map((p) => p.text)
  for (const [i, p] of parts.entries()) {
    if (!p.label || !/\bclick $/.test(parts[i - 1]?.text ?? '')) continue
    const named = NAV.filter((n) => n.label === p.text)
    // Two sections can hold the same label; the line names the section when it matters.
    const hit = named.find((n) => labels.includes(n.section) && n.section !== n.label) ?? named[0]
    if (hit) return hit.to
  }
  return null
}

/** Whether the reader already stands where a page would take them, a record opened from that list included. */
function arrived(to: string, here: { pathname: string; search: string }, records: boolean) {
  const [path = '', query] = to.split('?')
  if (here.pathname === path) return !query || [...new URLSearchParams(query)].every(([k, v]) => new URLSearchParams(here.search).get(k) === v)
  // A printed page of a record is not the record.
  return !/\/(new|folio|registration-card|invoice)$/.test(here.pathname) && records && here.pathname.startsWith(`${path}/`) && locate(here.pathname)?.detail === 'Details' && locate(here.pathname)?.page.to === path
}

/** The stays a step can work on: one in house to check out or charge, the next arrival for a check-in. */
function bookingsFor(step: string) {
  if (/Check out|Post charge|Post rebate|City ledger|Refund|extra key|Late check-out|Meter readings|Walk guest/.test(step)) return '/bookings?status=checked_in'
  if (/Check in|Assign room|Front desk|Card hold|Security deposit/.test(step)) return '/bookings?status=confirmed&sort=in&dir=asc'
  return '/bookings'
}

/** The address a line needs, or null when the open page already serves it. */
export function addressOf(at: Walkthrough, here: { pathname: string; search: string }): string | null {
  const line = linesOf(at)[at.line] ?? ''
  const menu = menuPage(line)
  // A step's first click opens its page, and so does any click picked while the guide is still open.
  const opens = at.line <= firstLine(at.flow, at.step) || here.pathname.startsWith('/guide')
  const step = opens ? guideFlow(at.flow)?.steps[at.step]?.to : undefined
  // The step's own address can be more exact than the menu's: a form or a tab of the same page.
  const onStay = opens && /^(On the booking|Open the booking|Open a stay|During the stay)\b/.test(line)
  const page = onStay ? '/bookings' : menu && !step?.startsWith(menu) ? menu : step
  const to = page === '/bookings' ? bookingsFor(linesOf(at).join(' ')) : page
  return to && !arrived(to, here, !menu || /\bopen (the|your) /.test(line)) ? to : null
}

/** Where a step starts: a line that only walks the menu to a form is done once the form is open. */
export function firstLine(flow: string, step: number): number {
  const [first = '', ...rest] = linesOf({ flow, step })
  const to = guideFlow(flow)?.steps[step]?.to ?? ''
  return rest.length > 0 && to.endsWith('/new') && MENU.test(first) && first.endsWith('**.') ? 1 : 0
}

/** The click before or after this one, across steps; null past either end. */
export function neighbour(at: Walkthrough, by: 1 | -1): Walkthrough | null {
  const line = at.line + by
  if (line >= 0 && line < linesOf(at).length) return { ...at, line }
  const step = at.step + by
  const lines = linesOf({ flow: at.flow, step })
  if (lines.length === 0) return null
  return { flow: at.flow, step, line: by === 1 ? firstLine(at.flow, step) : lines.length - 1 }
}
