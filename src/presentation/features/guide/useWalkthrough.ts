import { useSyncExternalStore } from 'react'

/** Where someone is in the flow they follow, kept for the browser tab so a reload stays on the click. */
export interface Walkthrough {
  flow: string
  step: number
  line: number
}

const KEY = 'guide-walkthrough'
const listeners = new Set<() => void>()

function restore(): Walkthrough | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Walkthrough> | null
    return typeof saved?.flow === 'string' && typeof saved.step === 'number' && typeof saved.line === 'number' ? { flow: saved.flow, step: saved.step, line: saved.line } : null
  } catch {
    return null
  }
}

let current = restore()

export function setWalkthrough(next: Walkthrough | null) {
  current = next
  try {
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next))
    else sessionStorage.removeItem(KEY)
  } catch {
    // Storage blocked: the walkthrough lasts until the page reloads.
  }
  listeners.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => void listeners.delete(notify)
}

export const useWalkthrough = () => useSyncExternalStore(subscribe, () => current)
