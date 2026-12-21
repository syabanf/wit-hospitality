import { describe, expect, it } from 'vitest'
import { GUIDE_FLOWS } from '@/application/guide'
import { GUIDE_CLICKS } from '@/application/guideClicks'
import { addressOf, firstLine, linesOf, menuPage, neighbour } from './path'

const at = (pathname: string, search = '') => ({ pathname, search })

describe('walkthrough path', () => {
  it('finds a page for every line that starts in the menu', () => {
    const lost = Object.values(GUIDE_CLICKS).flat(2).filter((line) => /^In the menu/.test(line) && !menuPage(line))
    expect(lost).toEqual([])
  })

  it('walks every click of every flow forward and back', () => {
    for (const flow of GUIDE_FLOWS) {
      const seen = [{ flow: flow.id, step: 0, line: 0 }]
      for (let next = neighbour(seen[0]!, 1); next; next = neighbour(next, 1)) seen.push(next)
      const skipped = flow.steps.slice(1).reduce((n, _, i) => n + firstLine(flow.id, i + 1), 0)
      expect(seen).toHaveLength(flow.steps.reduce((n, _, step) => n + linesOf({ flow: flow.id, step }).length, 0) - skipped)
      expect(neighbour(seen[0]!, -1)).toBeNull()
      expect(neighbour(seen[1]!, -1)).toEqual(seen[0])
    }
  })

  it('leaves the guide for every step someone can start from', () => {
    const stuck = GUIDE_FLOWS.flatMap((flow) => flow.steps.map((s, step) => ({ s, at: { flow: flow.id, step, line: firstLine(flow.id, step) } })).filter(({ s, at: from }) => s.to && !addressOf(from, at('/guide/booking'))))
    expect(stuck).toEqual([])
  })

  it('opens the filtered bookings a check-out needs', () => {
    expect(addressOf({ flow: 'guest-folio', step: 0, line: 0 }, at('/guide/booking'))).toBe('/bookings?status=checked_in')
  })

  it('opens the page of a step and stays when it is already open', () => {
    const flow = GUIDE_FLOWS.find((f) => f.steps[0]?.to === '/bookings/new')!
    const start = { flow: flow.id, step: 0, line: 0 }
    expect(addressOf(start, at('/guide/booking'))).toBe('/bookings/new')
    expect(addressOf({ ...start, line: firstLine(flow.id, 0) }, at('/guide/booking'))).toBe('/bookings/new')
    expect(addressOf(start, at('/bookings/new'))).toBeNull()
  })
})
