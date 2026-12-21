import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ArrowLeft, ArrowRight, ChevronDown, X } from 'lucide-react'
import { guideFlow, type GuideFlow } from '@/application/guide'
import { cn } from '@/lib/cn'
import { Button } from '../../ui/Button'
import { ClickList } from './Clicks'
import { actorLabel } from './labels'
import { addressOf, linesOf, menuPage, neighbour } from './path'
import { byGuest, follow } from './targets'
import { useHighlight } from './useHighlight'
import { setWalkthrough, useWalkthrough, type Walkthrough } from './useWalkthrough'

/** The click being followed, docked in the corner of whatever page is open. Each move opens the page the click is on and rings it there. */
export default function WalkthroughPanel() {
  const at = useWalkthrough()
  const flow = at ? guideFlow(at.flow) : undefined
  return at && flow?.steps[at.step] ? <Panel at={at} flow={flow} /> : null
}

function Panel({ at, flow }: { at: Walkthrough; flow: GuideFlow }) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const [folded, setFolded] = useState(false)
  const step = flow.steps[at.step]!
  const next = neighbour(at, 1)
  const before = neighbour(at, -1)

  // Moving to a click opens its page. Browsing away afterwards is the reader's choice, so only a move counts.
  useEffect(() => {
    const to = addressOf(at, { pathname, search })
    if (to) void navigate(to)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [at])

  const line = linesOf(at)[at.line] ?? ''
  const { found, left } = useHighlight(line, pathname, () => {
    // Saving can still be refused, so a click never leaves the page on its own.
    if (next && next.step === at.step && !menuPage(linesOf(next)[next.line] ?? '')) setWalkthrough(next)
  })

  function advance() {
    if (!follow(line, linesOf(at))) setWalkthrough(next)
  }

  return (
    <aside
      aria-label="Walkthrough"
      className={cn(
        'fixed right-4 z-40 flex max-h-[min(50dvh,28rem)] w-[min(23rem,calc(100vw-2rem))] flex-col rounded-card border border-line-strong bg-card text-fg shadow-float print:hidden',
        pathname.startsWith('/m') && !pathname.startsWith('/ma') && !pathname.startsWith('/me') ? 'bottom-28 md:bottom-4' : 'bottom-4',
        left && 'md:right-auto md:left-4',
      )}
    >
      <div className="flex items-start gap-1 p-4 pb-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-muted">{flow.title}</p>
          <p className="font-semibold">
            <span className="tabular">
              {at.step + 1} of {flow.steps.length}:
            </span>{' '}
            {step.title}
          </p>
          <p className="text-xs text-muted">{actorLabel(step.actor)}</p>
        </div>
        <Button size="icon-sm" variant="ghost" aria-label={folded ? 'Show the clicks' : 'Hide the clicks'} aria-expanded={!folded} onClick={() => setFolded(!folded)}>
          <ChevronDown aria-hidden className={cn('size-4 transition-transform', folded && 'rotate-180')} />
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label="End the walkthrough" onClick={() => setWalkthrough(null)}>
          <X aria-hidden className="size-4" />
        </Button>
      </div>
      {!folded && (
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-line px-2 py-3">
          <ClickList flow={flow.id} step={at.step} current={at.line} onPick={(line) => setWalkthrough({ ...at, line })} />
          {found === 'list' && (
            <p role="status" className="mx-2 mt-3 rounded-panel bg-raised p-3 text-xs">
              Pick one from the list, or press Next to open one.
            </p>
          )}
          {byGuest(line) && (
            <p role="status" className="mx-2 mt-3 rounded-panel bg-raised p-3 text-xs">
              The guest does this on their own page, from the link in their message.
            </p>
          )}
          {found === 'missing' && !byGuest(line) && (
            <p role="status" className="mx-2 mt-3 rounded-panel bg-warning-soft p-3 text-xs">
              This page does not show it yet. Do the click before this one, open another record, or sign in as {actorLabel(step.actor)}.
            </p>
          )}
        </div>
      )}
      <div className="flex justify-between gap-2 border-t border-line p-3">
        <Button size="sm" variant="soft" disabled={!before} onClick={() => setWalkthrough(before)}>
          <ArrowLeft aria-hidden className="size-3.5" /> Previous
        </Button>
        <Button size="sm" variant="solid" onClick={advance}>
          {next ? 'Next' : 'Finish'} {next && <ArrowRight aria-hidden className="size-3.5" />}
        </Button>
      </div>
    </aside>
  )
}
