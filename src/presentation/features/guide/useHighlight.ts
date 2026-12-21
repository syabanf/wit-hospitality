import { useEffect, useState } from 'react'
import { findTargets, namesMore, type Targets } from './targets'

const SECTION = 'data-guide-section'
const CONTROL = 'data-guide-control'

export type Found = 'looking' | 'found' | 'list' | 'missing'

/** How long a page may take to load before the panel says the click is not on it. */
const PATIENCE = 4000

function mark(name: string, wanted: readonly Element[]) {
  document.querySelectorAll(`[${name}]`).forEach((e) => !wanted.includes(e) && e.removeAttribute(name))
  wanted.forEach((e) => !e.hasAttribute(name) && e.setAttribute(name, ''))
}

/**
 * Rings what the line names and scrolls to it once, for as long as the line is current.
 * `onDone` runs when the reader clicks the button that ends the line, or picks the record it asks for.
 */
export function useHighlight(line: string, place: string, onDone: () => void): { found: Found; left: boolean } {
  const [state, setState] = useState<{ found: Found; left: boolean }>({ found: 'looking', left: false })

  useEffect(() => {
    let now: Targets | null = null
    let scrolled = false
    let queued = 0
    let ended = false
    const report = (found: Found, left: boolean) => setState((s) => (s.found === found && s.left === left ? s : { found, left }))

    function look() {
      queued = 0
      if (ended) return
      const t = findTargets(line)
      now = t
      mark(SECTION, t.section ? [t.section] : [])
      mark(CONTROL, t.controls)
      const first = t.controls[0] ?? t.section
      if (!first) return
      if (!scrolled) {
        scrolled = true
        first.scrollIntoView({ block: window.innerWidth < 1024 || first.clientHeight > window.innerHeight / 2 ? 'start' : 'center', behavior: 'smooth' })
      }
      // The panel sits bottom right; it moves over when the target is on that side.
      const box = first.getBoundingClientRect()
      report(t.list ? 'list' : 'found', box.left > window.innerWidth - 480)
    }
    const queue = () => {
      queued ||= window.setTimeout(look, 120)
    }
    const onClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return
      const done = now?.last?.contains(e.target) || (now?.list?.contains(e.target) && e.target.closest('tbody tr, a[href]') && !namesMore(line))
      if (done) window.setTimeout(() => !ended && onDone(), 300)
    }

    report('looking', false)
    queue()
    const watch = new MutationObserver(queue)
    watch.observe(document.body, { childList: true, subtree: true, characterData: true })
    const late = window.setTimeout(() => setState((s) => (s.found === 'looking' && namesMore(line) ? { ...s, found: 'missing' } : s)), PATIENCE)
    document.addEventListener('click', onClick, true)
    return () => {
      ended = true
      watch.disconnect()
      window.clearTimeout(queued)
      window.clearTimeout(late)
      document.removeEventListener('click', onClick, true)
      mark(SECTION, [])
      mark(CONTROL, [])
    }
    // onDone reads the current line; a new line restarts the effect.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [line, place])

  return state
}
