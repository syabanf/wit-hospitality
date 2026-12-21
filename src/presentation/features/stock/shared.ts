import type { ReceiptStatus } from '@/domain/stock'
import { TRANSACTION_TONE } from '../shared/tones'

export const RECEIPT_TONE = (status: ReceiptStatus) => (status === 'cancelled' || status === 'opening' ? 'neutral' : TRANSACTION_TONE[status])

/** A movement's quantity with its sign. */
export const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
