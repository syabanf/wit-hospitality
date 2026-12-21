import { clickParts } from '@/application/guideClicks'
import { locate } from '../../layouts/dashboard/nav'

export interface Targets {
  /** The card or list the line works in. */
  section: Element | null
  /** Buttons, tabs and fields the line names, in its order. */
  controls: Element[]
  /** The button that ends the line, when it ends on one. */
  last: Element | null
  /** A link or tab the line says to click: opening it changes nothing, so Next may do it. */
  way: HTMLElement | null
  /** Whether a label of the line is not on the page yet. */
  partial: boolean
  /** The list to pick a record from, when the line says to open one and the page still shows the list. */
  list: Element | null
}

const CLICKABLE = 'button, a, [role=tab]'
const clean = (t: string | null | undefined) => (t ?? '').replace(/[\s·]+/g, ' ').trim()
const shown = (e: Element) => e.getClientRects().length > 0 && !e.closest('[aria-label="Walkthrough"]')
const names = (e: Element) => [clean(e.getAttribute('aria-label')), clean(e.textContent)]
/** A button may carry more than its label: a count, an amount, a name. */
const says = (e: Element, label: string) => names(e).some((n) => n === label) || names(e).some((n) => n.startsWith(`${label} `) && n.length < label.length + 40)

function all(root: ParentNode, selector: string) {
  return [...root.querySelectorAll(selector)].filter(shown)
}

const cardOf = (e: Element) => e.closest('section, article, form, dialog, .rounded-card, .rounded-panel') ?? e.parentElement

function findCard(root: ParentNode, label: string) {
  const heading = all(root, 'h2, h3, h4, legend').find((h) => clean(h.textContent) === label)
  return heading ? cardOf(heading) : null
}

function findControl(root: ParentNode, label: string): Element | null {
  const clickable = all(root, CLICKABLE)
  const exact = clickable.find((e) => names(e).includes(label))
  if (exact) return exact
  const field = all(root, 'label, legend').find((l) => clean(l.textContent).replace(/ ?\*$/, '') === label)
  if (field) return field.parentElement ?? field
  const input = all(root, 'input, select, textarea').find((e) => clean(e.getAttribute('aria-label')) === label)
  if (input) return input
  const select = all(root, 'select').find((s) => [...(s as HTMLSelectElement).options].some((o) => clean(o.textContent) === label))
  if (select) return select
  const loose = clickable.find((e) => says(e, label))
  if (loose) return loose
  const text = all(root, 'p, span, dt, th, strong').find((e) => clean(e.textContent) === label)
  return text ? (text.closest(CLICKABLE) ?? text) : null
}

const OPENS = /\bopen (the|a|an|your|its|it|one)\b|^on the (booking|account|group|profile|incident|item|job|statement|period)\b/i
/** Without a label, "Click the box in use" points at a row as well. */
const PICKS_ROW = /\b(open|click|tap|find) (the|a|its|one)\b/i
/** Lines about nothing to do, or about something the console does. */
const HANDS_OFF = /^(nothing|employees|plans|due tasks)\b/i
/** Lines the guest does on their own phone. */
export const byGuest = (line: string) => /^(the guest|they)\b|\bthe guest goes\b/i.test(line)

/** Which record suits a step, by the status its row shows. Bookings are filtered by address in ./path. */
const SUITS: ReadonlyArray<readonly [RegExp, RegExp]> = [
  [/free box/, /\bfree\b/i],
  [/box in use/, /in use/i],
  [/Mark delivered/, /Preparing/],
  [/Void delivery/, /Delivered/],
  [/Start preparing/, /New|Placed/],
  [/Verify/, /Done|To verify/],
  [/Post\b/, /Approved/],
]

/** The part of a line that happens on the page: the way there through the menu is already walked. */
function onPage(line: string) {
  const phone = /^Open the phone app[,.]? ?/
  // Past its home screen, the phone app is open on the page the line's tabs lead to.
  if (phone.test(line) && location.pathname !== '/m') return []
  const parts = clickParts(line.replace(phone, ''))
  if (!/\bin the menu\b|^sign in\b/i.test(line)) return parts
  // The menu opened the form as well, so nothing is left to point at but the form.
  if (location.pathname.endsWith('/new')) return []
  return parts.slice(parts.findIndex((p, i) => p.label && /\bclick $/.test(parts[i - 1]?.text ?? '')) + 1)
}

/** Records a villa's page lists, opened by the second half of "open the villa and click the unit". */
const nestedIn = (line: string) => (!location.pathname.startsWith('/property/villas/') ? null : /click the room type\b/.test(line) ? '/property/room-types/' : /click the unit\b/.test(line) ? '/property/units/' : null)
const opensRecord = (href: string | null) => !!href?.startsWith(`${location.pathname}/`) && !/\/new\b/.test(href)
const rowsOf = (list: Element) => [...list.querySelectorAll<HTMLElement>('tbody tr.cursor-pointer')]
const linksOf = (list: ParentNode) => [...list.querySelectorAll<HTMLElement>('a[href]')].filter((a) => opensRecord(a.getAttribute('href')))

function findList(root: ParentNode) {
  const table = all(root, 'table').find((t) => rowsOf(t).length > 0 || linksOf(t).length > 0)
  if (table) return table
  const link = linksOf(root).find((a) => shown(a) && !a.closest('nav, header'))
  return link ? cardOf(link) : null
}

/** Finds on the open page what a line of the guide names. */
export function findTargets(line: string): Targets {
  const root = document.querySelector('dialog[open]') ?? document.querySelector('main') ?? document.body
  const parts = onPage(line)
  let section: Element | null = null
  let last: Element | null = null
  let way: HTMLElement | null = null
  let partial = false
  const controls: Element[] = []
  parts.forEach((p, i) => {
    if (!p.label) return
    const isCard = /\bcards? $/i.test(parts[i - 1]?.text ?? '')
    const card = isCard ? findCard(root, p.text) : null
    if (card) {
      section ??= card
      return
    }
    // The name of a card also works without the word: "goes to Late check-out".
    const hit = (section && findControl(section, p.text)) ?? findControl(root, p.text)
    if (hit) {
      controls.push(hit)
      if (parts.slice(i + 1).every((rest) => !rest.label) && hit.matches(CLICKABLE)) last = hit
      const told = /(\b(click|tap)s?|(^|, )then) (the (tab|tile) )?$/i.test(parts[i - 1]?.text ?? '')
      if (told && !/^Print/.test(p.text) && hit instanceof HTMLElement && hit.matches('[role=tab]:not([aria-selected=true]), a[href^="/"]:not([target])')) way ??= hit
      return
    }
    const named = findCard(root, p.text)
    section ??= named
    if (!named) partial = true
  })
  if (section || controls.length > 0) return { section, controls, last, way, partial, list: null }

  const words = parts.map((p) => p.text).join('')
  const labelled = parts.some((p) => p.label)
  // A record is open already: "open the booking" has been done, "open a stay" is still to do.
  const inRecord = locate(location.pathname)?.detail === 'Details' && !/\b(open a|click the)\b/i.test(words)
  const wantsList = !inRecord && (labelled ? OPENS : PICKS_ROW).test(words)
  const nested = nestedIn(line)
  const list = nested ? all(root, `a[href^="${nested}"]:not([href*="/new"])`)[0] ?? null : wantsList ? findList(root) : null
  // A line that names nothing is about the page as a whole: point at its form, or its first card.
  const whole = labelled || wantsList || HANDS_OFF.test(words) || byGuest(line) ? undefined : (all(root, 'form')[0] ?? all(root, 'table, section.rounded-card')[0] ?? all(root, '.rounded-card')[0])
  return { section: list ?? whole ?? null, controls, last, way, partial, list }
}

/** Whether the line still has buttons or fields to show once its record is open. */
export const namesMore = (line: string) => onPage(line).some((p) => p.label)

/**
 * Does the harmless half of a click for a reader who presses Next: opens the link, the tab or the record of the list that suits the step.
 * Buttons stay theirs, since those save, send and pay. True when the line still has something to show on the page this opens.
 */
export function follow(line: string, step: readonly string[]): boolean {
  const { way, partial, list } = findTargets(line)
  if (way) {
    way.click()
    return partial
  }
  if (!list) return false
  if (list instanceof HTMLAnchorElement) {
    list.click()
    return partial
  }
  const rows = rowsOf(list)
  const rest = step.slice(step.indexOf(line)).join(' ')
  const status = SUITS.find(([needs]) => needs.test(rest))?.[1]
  const choices = rows.length > 0 ? rows : linksOf(list)
  const record = choices.find((e) => status?.test(e.textContent ?? '')) ?? choices[0]
  record?.click()
  // "Open the villa and click the unit" still has its second half to do.
  return !!record && (partial || / and click the /.test(line))
}
