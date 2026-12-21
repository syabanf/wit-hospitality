import type { LostStatus } from '@/domain/lostFound'
import type { Tone } from '../../ui/Badge'

export const LOST_TONE: Record<LostStatus, Tone> = { found: 'accent', stored: 'neutral', contacted: 'info', returned: 'success', disposed: 'neutral', donated: 'neutral' }
