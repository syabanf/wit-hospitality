import { Children, type ReactNode } from 'react'
import { Card } from './Card'
import { FactGrid, Headline } from './Headline'
import { PageBar } from './PageBar'
import { EmptyState } from './States'

interface RecordPageProps {
  /** The list this record belongs to. */
  fallback: string
  label: string
  /** Leave out on a page that adds a record: only the form shows. */
  title?: string
  tag?: ReactNode
  facts?: ReadonlyArray<readonly [string, ReactNode]>
  actions?: ReactNode
  children?: ReactNode
}

/** A record on its own route: Back, its name and facts, then its form and history. */
export function RecordPage({ fallback, label, title, tag, facts = [], actions, children }: RecordPageProps) {
  return (
    <>
      <PageBar fallback={fallback} label={label} actions={actions} />
      <div className="space-y-4">
        {title && (
          <Card aria-label={title}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <Headline className="min-w-0 break-words">{title}</Headline>
              {tag && <div className="flex flex-wrap gap-1.5">{tag}</div>}
            </div>
            <FactGrid className="mt-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4" facts={facts} />
          </Card>
        )}
        {!title && Children.toArray(children).length === 0 && <EmptyState title="Your role cannot add this">Ask an administrator to add it, or to change what your role may do.</EmptyState>}
        {children}
      </div>
    </>
  )
}
