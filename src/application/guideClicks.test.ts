import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GUIDE_FLOWS } from './guide'
import { GUIDE_CLICKS, clickParts } from './guideClicks'

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return e.name === 'guide' ? [] : sources(path)
    return /\.tsx?$/.test(e.name) && !e.name.includes('.test.') ? [readFileSync(path, 'utf8')] : []
  })
// Screen text sits between quotes, tags, braces or template marks; a label has to fill the whole gap.
const TEXTS = new Set(
  ['src/presentation', 'src/domain'].flatMap(sources).flatMap((s) => s.split(/['"`<>{}$]|\\u\S{4}/).map((t) => t.replace(/[\s·]+/g, ' ').trim())),
)

describe('guide clicks', () => {
  it('gives every step of every flow its clicks', () => {
    expect(Object.keys(GUIDE_CLICKS).sort()).toEqual(GUIDE_FLOWS.map((f) => f.id).sort())
    for (const f of GUIDE_FLOWS) {
      const steps = GUIDE_CLICKS[f.id]!
      expect(steps.length, f.id).toBe(f.steps.length)
      steps.forEach((lines, i) => expect(lines.length, `${f.id} step ${i + 1}`).toBeGreaterThan(0))
    }
  })

  it('names only labels the screens show', () => {
    const missing = Object.entries(GUIDE_CLICKS).flatMap(([id, steps]) =>
      steps.flatMap((lines, i) => lines.flatMap(clickParts).filter((p) => p.label && !TEXTS.has(p.text) && !/^Sign level \d$/.test(p.text)).map((p) => `${id} ${i + 1}: ${p.text}`)),
    )
    expect(missing).toEqual([])
  })
})
