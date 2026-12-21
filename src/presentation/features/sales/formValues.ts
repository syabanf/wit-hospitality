export interface FormField {
  name: string
  label: string
  type?: 'text' | 'number' | 'date' | 'datetime-local' | 'time' | 'email' | 'tel' | 'textarea' | 'select' | 'switch' | 'file' | 'checks'
  options?: ReadonlyArray<{ value: string; label: string }>
  value?: string | number | boolean | null
  /** The ticked options of a `checks` field. */
  values?: readonly string[]
  hint?: string
  wide?: boolean
}

/** Reads a submitted form by field name; an empty number is NaN, so the rule asks for it. */
export class FormValues {
  readonly data: FormData
  constructor(data: FormData) {
    this.data = data
  }
  text = (name: string) => String(this.data.get(name) ?? '')
  /** Every ticked option of a `checks` field. */
  all = <T extends string>(name: string) => this.data.getAll(name).map(String) as T[]
  num = (name: string) => (this.text(name).trim() ? Number(this.text(name)) : NaN)
  on = (name: string) => this.data.get(name) === 'on'
  file(name: string): File | null {
    const f = this.data.get(name)
    return f instanceof File && f.size > 0 ? f : null
  }
  /** One of the options a select offered. */
  pick = <T extends string>(name: string) => this.text(name) as T
}
