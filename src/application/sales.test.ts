import { beforeEach, describe, expect, it } from 'vitest'
import { fixedClock } from '@/infrastructure/clock'
import { createMockPorts } from '@/infrastructure/mock'
import { createServices } from './services'

let s: ReturnType<typeof createServices>
beforeEach(() => {
  s = createServices(createMockPorts(fixedClock('2026-12-21'), 0))
})
const signIn = (who: string) => s.access.login({ email: `${who}@balivillas.id`, password: 'villa123' })

describe('sales workspace', () => {
  it('cuts records to the reader’s team', async () => {
    await signIn('budi')
    const mine = await s.sales.workspace()
    expect(mine.me.position).toBe('sales_executive')
    expect(mine.accounts.length).toBeGreaterThan(0)
    for (const list of [mine.accounts, mine.opportunities, mine.groups, mine.contracts]) expect(list.every((r) => r.ownerId === 'seat-budi')).toBe(true)
    await signIn('laras')
    expect((await s.sales.workspace()).accounts.length).toBeGreaterThan(mine.accounts.length)
  })
  it('warns about an account another person owns', async () => {
    await signIn('budi')
    const hidden = (await s.sales.workspace()).accounts.map((a) => a.id)
    await signIn('bayu')
    const theirs = (await s.sales.workspace()).accounts.find((a) => a.ownerId === 'seat-maya')!
    await signIn('budi')
    expect(hidden).not.toContain(theirs.id)
    expect(await s.sales.duplicates({ name: theirs.name, npwp: '', email: '', phone: '' })).toMatchObject([{ id: theirs.id, owner: 'Maya Anggraini' }])
  })
  it('leaves nothing behind after a refusal', async () => {
    await signIn('budi')
    const before = (await s.sales.workspace()).activities.length
    await expect(s.sales.run('planActivity', { type: 'call', accountId: '', contactId: null, at: '', objective: '', priority: 'normal' })).rejects.toThrow()
    expect((await s.sales.workspace()).activities).toHaveLength(before)
  })
  it('writes who changed what, and the attempts it refused', async () => {
    await signIn('bayu')
    const w = await s.sales.workspace()
    const c = w.contracts.find((x) => x.status === 'waiting_dos')!
    await s.sales.run('approveContract', { id: c.id })
    await expect(s.sales.run('approveContract', { id: c.id })).rejects.toThrow()
    const [done, refused] = (await s.sales.workspace()).log.slice(-2)
    expect(done).toMatchObject({ outcome: 'success', action: 'approve', code: c.code, by: 'Bayu Mahendra' })
    expect(done!.changes).toContainEqual({ field: 'status', before: 'waiting_dos', after: 'waiting_gm' })
    expect(refused).toMatchObject({ outcome: 'refused', code: 'approveContract' })
  })
  it('locks someone out of sales', async () => {
    await signIn('bayu')
    const { lastSeenOn: _seen, ...seat } = (await s.sales.workspace()).seats.find((x) => x.id === 'seat-budi')!
    await s.sales.run('saveSeat', { ...seat, locked: true, handOverTo: null, reason: '' })
    await signIn('budi')
    await expect(s.sales.workspace()).rejects.toThrow(/locked/)
  })
  it('keeps HR out', async () => {
    await signIn('nia')
    await expect(s.sales.workspace()).rejects.toThrow()
    expect(await s.sales.position()).toBeNull()
  })
})
