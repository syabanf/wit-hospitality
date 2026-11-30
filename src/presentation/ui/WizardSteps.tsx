import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'

/**
 * A wizard's step list. Phones and tablets show "Step 2 of 6", the step name and a segmented bar;
 * from lg a numbered rail with the current step in red and done steps in ink. Done steps stay
 * clickable so the user can go back; steps ahead stay locked until Next reaches them.
 */
export function WizardSteps({ steps, current, onSelect }: { steps: readonly string[]; current: number; onSelect: (index: number) => void }) {
  return (
    <nav aria-label="Steps" className="mb-4 rounded-card border border-line bg-card px-5 py-4 shadow-card">
      <div className="lg:hidden">
        <p className="text-xs font-medium text-muted">
          Step {current + 1} of {steps.length}
        </p>
        <p className="text-base font-semibold tracking-tight">{steps[current]}</p>
        <div aria-hidden className="mt-3 flex gap-1">
          {steps.map((label, i) => (
            <span key={label} className={cn('h-1.5 flex-1 rounded-full', i < current ? 'bg-fg' : i === current ? 'bg-accent' : 'bg-control')} />
          ))}
        </div>
      </div>
      <ol className="hidden items-center lg:flex">
        {steps.map((label, i) => {
          const done = i < current
          const now = i === current
          return (
            <li key={label} className="flex min-w-0 flex-1 items-center last:flex-none">
              <button type="button" disabled={i > current} aria-current={now ? 'step' : undefined} onClick={() => onSelect(i)} className="group flex shrink-0 items-center gap-2 rounded-full pr-1 disabled:cursor-not-allowed">
                <span
                  className={cn(
                    'grid size-8 place-items-center rounded-full text-xs font-semibold transition-colors',
                    done ? 'bg-fg text-card group-hover:bg-accent-strong group-hover:text-white' : now ? 'bg-accent-strong text-white shadow-glow' : 'bg-raised text-subtle ring-1 ring-line-strong',
                  )}
                >
                  {done ? <Check aria-hidden className="size-4" strokeWidth={3} /> : i + 1}
                </span>
                <span className={cn('text-sm whitespace-nowrap', now ? 'font-semibold text-fg' : done ? 'sr-only font-medium text-fg xl:not-sr-only' : 'sr-only text-muted xl:not-sr-only')}>{label}</span>
              </button>
              {i < steps.length - 1 && <span aria-hidden className={cn('mx-3 h-0.5 min-w-4 flex-1 rounded-full', done ? 'bg-fg' : 'bg-line-strong')} />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
