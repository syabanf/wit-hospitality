import { RuleError } from '../errors'

/** Field errors a form shows next to its inputs. */
export class SalesInputError extends Error {
  readonly errors: Record<string, string>
  constructor(errors: Record<string, string>) {
    super(Object.values(errors)[0])
    this.errors = errors
  }
}

export type Errors = Record<string, string | false | undefined>
/** Throws the field errors that apply; nothing when every field is fine. */
export function refuse(errors: Errors) {
  const found = Object.fromEntries(Object.entries(errors).filter((e): e is [string, string] => Boolean(e[1])))
  if (Object.keys(found).length > 0) throw new SalesInputError(found)
}
/** Throws when the record is in the wrong state for the step. */
export function state(ok: boolean, message: string) {
  if (!ok) throw new RuleError('SALES_INVALID_STATE', message)
}
export const short = (v: string, min = 3) => v.trim().length < min
export const whole = (n: number, min = 0) => !Number.isFinite(n) || n < min
export const badEmail = (v: string) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
