import { useEffect, useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Pencil, Trash2, X } from 'lucide-react'
import type { SalesCommand, SalesCommands } from '@/domain/sales/commands'
import { Button } from '../../ui/Button'
import { buttonStyles, type ButtonVariant } from '../../ui/buttonStyles'
import type { FormField, FormValues } from './formValues'
import { CommandForm } from './kit'
import type { SalesAct } from './useSales'

/** A button that opens a dialog; its content mounts when it opens. */
export function DialogButton({ title, hint, label, icon, variant = 'soft', size = 'sm', className, children }: { title: string; hint?: string; label: string; icon?: ReactNode; variant?: ButtonVariant; size?: 'sm' | 'md'; className?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size={size} variant={variant} className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {icon} {label}
      </Button>
      {open && (
        <Dialog title={title} hint={hint} onClose={() => setOpen(false)}>
          {children}
        </Dialog>
      )}
    </>
  )
}

function Dialog({ title, hint, onClose, children }: { title: string; hint?: string; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const [box, setBox] = useState<HTMLDialogElement | null>(null)
  const id = useId()
  useEffect(() => box?.showModal(), [box])
  const close = () => box?.close()
  return (
    <dialog ref={setBox} aria-labelledby={id} onClose={onClose} className="m-auto max-h-[calc(100dvh-2rem)] w-[min(44rem,calc(100vw-2rem))] cursor-default overflow-y-auto rounded-card border border-line bg-card p-5 text-left text-base font-normal whitespace-normal text-fg shadow-float backdrop:bg-ink/50">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id={id} className="text-lg font-semibold tracking-tight">{title}</h2>
          {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={close}>
          <X aria-hidden className="size-4" />
        </Button>
      </div>
      {children(close)}
    </dialog>
  )
}

const Blocked = ({ why, close }: { why: string; close: () => void }) => (
  <>
    <p className="rounded-panel bg-warning-soft p-3 text-sm">{why}</p>
    <Button className="mt-4" variant="card" onClick={close}>
      Close
    </Button>
  </>
)

/** Every edit and delete names its record by id. */
const idOf = (input: object) => ('id' in input ? String(input.id) : '')

export interface EditSpec<C extends SalesCommand> {
  command: C
  /** The record as it stands: tells whether its state still allows a change. */
  current: SalesCommands[C]
  fields: readonly FormField[]
  input: (v: FormValues) => SalesCommands[C] | Promise<SalesCommands[C]>
}

/** Opens the record's fields in a dialog, or says why they are locked. */
export function EditButton<C extends SalesCommand>({ act, name, spec, size }: { act: SalesAct; name: string; spec: EditSpec<C>; size?: 'sm' | 'md' }) {
  if (!act.w.may(spec.command)) return null
  return (
    <DialogButton title={`Edit ${name}`} label="Edit" size={size} variant={size === 'md' ? 'card' : 'soft'} icon={<Pencil aria-hidden className="size-3.5" />}>
      {(close) => {
        const why = act.w.refusal(spec.command, spec.current)
        return why ? <Blocked why={why} close={close} /> : <CommandForm act={act} command={spec.command} id={`-edit-${idOf(spec.current)}`} submit="Save changes" done="Changes saved" fields={spec.fields} input={spec.input} onDone={close} />
      }}
    </DialogButton>
  )
}

export const EditLink = ({ to, size = 'sm' }: { to: string; size?: 'sm' | 'md' }) => (
  <Link to={to} className={buttonStyles({ variant: size === 'md' ? 'card' : 'soft', size })}>
    <Pencil aria-hidden className="size-3.5" /> Edit
  </Link>
)

/** Asks before it deletes, or says why the record stays. */
export function DeleteButton<C extends SalesCommand>({ act, name, command, input, effect, size, onDone }: { act: SalesAct; name: string; command: C; input: SalesCommands[C]; effect?: string; size?: 'sm' | 'md'; onDone?: () => void }) {
  if (!act.w.may(command)) return null
  return (
    <DialogButton title={`Delete ${name}?`} label="Delete" size={size} variant={size === 'md' ? 'card' : 'soft'} icon={<Trash2 aria-hidden className="size-3.5" />}>
      {(close) => {
        const why = act.w.refusal(command, input)
        if (why) return <Blocked why={why} close={close} />
        const key = `${command}-${JSON.stringify(input)}`
        return (
          <>
            <p className="text-sm">{effect ?? 'The record leaves every list.'} You cannot undo this.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                variant="accent"
                loading={act.busy === key}
                onClick={async () => {
                  if (!(await act.run(command, input, 'Deleted', key))) return
                  close()
                  onDone?.()
                }}
              >
                <Trash2 aria-hidden className="size-4" /> Delete
              </Button>
              <Button variant="card" onClick={close}>
                Keep it
              </Button>
            </div>
          </>
        )
      }}
    </DialogButton>
  )
}

export const RowButtons = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-1.5 md:flex-nowrap md:justify-end">{children}</div>
