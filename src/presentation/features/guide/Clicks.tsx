import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Check, Play } from 'lucide-react'
import type { GuideFlow } from '@/application/guide'
import { GUIDE_CLICKS, clickParts } from '@/application/guideClicks'
import { cn } from '@/lib/cn'
import { Button } from '../../ui/Button'
import { actorLabel } from './labels'
import { firstLine } from './path'
import { setWalkthrough } from './useWalkthrough'

/** A click line with its screen labels set apart from the sentence. */
const lineText = (line: string): ReactNode =>
  clickParts(line).map((p, i) =>
    p.label ? (
      <strong key={i} className="rounded-md border border-line-strong bg-card px-1.5 py-0.5 font-medium [box-decoration-break:clone]">
        {p.text}
      </strong>
    ) : (
      p.text
    ),
  )

/** The clicks of one step, numbered. In the walkthrough, `current` is the click under way and each line can be picked. */
export function ClickList({ flow, step, current, onPick }: { flow: string; step: number; current?: number; onPick?: (line: number) => void }) {
  const active = useRef<HTMLLIElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' })
  }, [step, current])
  return (
    <ol className={cn('text-sm', !onPick && 'space-y-2')}>
      {(GUIDE_CLICKS[flow]?.[step] ?? []).map((line, i) => {
        const body = (
          <>
            <span className="w-4 shrink-0 text-right font-medium text-muted tabular">{current !== undefined && i < current ? <Check aria-label="Done" className="mt-1 size-4 text-success" /> : `${i + 1}.`}</span>
            <span className="min-w-0 leading-relaxed">{lineText(line)}</span>
          </>
        )
        return onPick ? (
          <li key={line} ref={i === current ? active : undefined} aria-current={i === current ? 'step' : undefined}>
            <button type="button" onClick={() => onPick(i)} className={cn('flex w-full cursor-pointer gap-2.5 rounded-panel p-2 text-left', i === current ? 'bg-accent-soft' : 'hover:bg-raised')}>
              {body}
            </button>
          </li>
        ) : (
          <li key={line} className="flex gap-2.5">
            {body}
          </li>
        )
      })}
    </ol>
  )
}

/** A flow as instructions: each step with who does it, what to click in order, and the page it happens on. */
export function FlowClicks({ flow }: { flow: GuideFlow }) {
  return (
    <ol className="divide-y divide-line">
      {flow.steps.map((s, i) => (
        <li key={s.title} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 gap-y-3 py-5 first:pt-0 last:pb-0 lg:grid-cols-[1.75rem_15rem_minmax(0,1fr)]">
          <span className="grid size-7 place-items-center rounded-full bg-ink text-xs font-semibold text-on-ink tabular">{i + 1}</span>
          <div>
            <h4 className="font-semibold">{s.title}</h4>
            <p className="text-xs text-muted">{actorLabel(s.actor)}</p>
            {s.to && (
              <Link to={s.to} className="mt-1 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-info-text hover:underline">
                Open the page <ArrowRight aria-hidden className="size-3.5" />
              </Link>
            )}
          </div>
          <div className="col-start-2 rounded-panel bg-raised p-4 lg:col-start-3">
            <ClickList flow={flow.id} step={i} />
            <Button size="sm" variant="ghost" className="mt-3 -ml-2" aria-label={`Follow along from step ${i + 1}, ${s.title}`} onClick={() => setWalkthrough({ flow: flow.id, step: i, line: firstLine(flow.id, i) })}>
              <Play aria-hidden className="size-3.5" /> Follow along from here
            </Button>
          </div>
        </li>
      ))}
    </ol>
  )
}
