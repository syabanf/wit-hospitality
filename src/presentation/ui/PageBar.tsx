import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useGoBack } from '../hooks/useGoBack'
import { Button } from './Button'

/**
 * Top of a detail page: Back on the left, the page's actions on the right.
 * On a phone the actions take their own row and share it evenly.
 */
export function PageBar({ fallback, label, actions }: { fallback: string; label: string; actions?: ReactNode }) {
  const back = useGoBack(fallback)
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <Button variant="card" onClick={back}>
        <ArrowLeft aria-hidden className="size-4" />
        {label}
      </Button>
      {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto [&>*]:grow sm:[&>*]:grow-0">{actions}</div>}
    </div>
  )
}
