import { Link, useNavigate } from 'react-router'
import { Plus } from 'lucide-react'
import { REPLY_HOURS, replyRate } from '@/domain/sales/figures'
import { PLATFORM, PLATFORM_MAX, REVIEW_STATUS, SENTIMENT, type Review } from '@/domain/sales/model'
import { hoursSince, isNegative, reviewStatus } from '@/domain/sales/rules'
import { fullDay } from '@/lib/dates'
import { percent, plural } from '@/lib/format'
import { StatusPill, Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Input } from '../../ui/Field'
import { PageBar } from '../../ui/PageBar'
import { StatTile } from '../../ui/StatTile'
import { DialogButton, RowButtons } from './actions'
import { CommandForm, Panel, SalesPage, SalesTable } from './kit'
import { readReview, reviewFields } from './recordFields'
import { ReviewActions } from './records'
import { EscalateForm, ReplyForm } from './ReviewPage'
import { RatingChart, TopicChart } from './salesCharts'
import { options, REVIEW_TONE, scoreText, SENTIMENT_TONE, useFilters, villaOptions } from './useSales'
import { useSubPage } from '../../hooks/useSubPage'

/** How the reply stands against the 24 hours. */
function slaOf(r: Review, now: string) {
  const hours = hoursSince(r.at, r.reply?.at ?? now)
  if (r.reply) return hours <= REPLY_HOURS ? 'In time' : `After ${hours} hours`
  return hours > REPLY_HOURS ? `Late by ${hours - REPLY_HOURS} hours` : `${REPLY_HOURS - hours} hours left`
}

/** S25: reviews from every platform, their replies and the repairs they started. */
export default function ReviewsPage() {
  const f = useFilters()
  const { sub } = useSubPage('/sales/reviews')
  const navigate = useNavigate()
  return (
    <SalesPage>
      {(w, act) => {
        const now = `${w.today}T23:59:59`
        const late = (r: Review) => !r.reply && hoursSince(r.at, now) > REPLY_HOURS
        const base = w.reviews.filter((r) => (!f.get('villa') || r.villaId === f.get('villa')) && (!f.get('platform') || r.platform === f.get('platform')) && (!f.get('sentiment') || r.sentiment === f.get('sentiment')) && (!f.get('topic') || r.topics.includes(f.get('topic'))) && (!f.get('from') || r.at.slice(0, 10) >= f.get('from')) && (!f.get('to') || r.at.slice(0, 10) <= f.get('to')) && (!f.get('q') || `${r.text} ${r.topics.join(' ')} ${r.code}`.toLowerCase().includes(f.get('q').toLowerCase())))
        const tests: Record<string, (r: Review) => boolean> = { '': () => true, negative: isNegative, late, open: (r) => !r.reply }
        const status = f.get('status')
        const rows = base.filter(tests[status] ?? ((r) => reviewStatus(r) === status))
        const rate = replyRate(base)
        const google = base.filter((r) => r.platform === 'google')
        const open = base.filter((r) => !r.reply)
        const repairs = base.filter((r) => reviewStatus(r) === 'escalated')
        const toggle = (s: string) => f.set({ status: status === s ? '' : s })
        const chips = [{ value: '', label: 'All' }, { value: 'open', label: 'No reply yet' }, { value: 'late', label: 'Reply late' }, { value: 'negative', label: 'Negative' }, ...REVIEW_STATUS.keys.map((s) => ({ value: s as string, label: REVIEW_STATUS.map[s] }))]
        if (sub === 'new' && w.may('addReview'))
          return (
            <>
              <PageBar fallback="/sales/reviews" label="Reviews" />
              <Panel title="Record a review">
                <CommandForm
                  act={act}
                  command="addReview"
                  submit="Save review"
                  done="Review recorded"
                  onDone={(r) => navigate(`/sales/reviews/${r.id}`)}
                  fields={reviewFields(w)}
                  input={readReview}
                />
              </Panel>
            </>
          )
        return (
          <div className="space-y-4">
            {w.may('addReview') && (
              <div className="flex justify-end">
                <Link to="/sales/reviews/new" className={buttonStyles({ variant: 'accent' })}>
                  <Plus aria-hidden className="size-4" /> Record a review
                </Link>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label="Average Google score" value={google.length ? `${(google.reduce((n, r) => n + r.score, 0) / google.length).toFixed(1)} of 5` : 'N/A'} hint={plural(google.length, 'review')} active={f.get('platform') === 'google'} onClick={() => f.set({ platform: f.get('platform') === 'google' ? '' : 'google' })} />
              <StatTile label="Answered within 24 hours" value={rate === null ? 'N/A' : percent(rate, { digits: 0 })} hint={`Of ${plural(base.length, 'review')}`} />
              <StatTile label="No reply yet" value={open.length} hint={`${base.filter(late).length} late`} active={status === 'open'} onClick={() => toggle('open')} />
              <StatTile label="With a department" value={repairs.length} hint="Repair within 48 hours" active={status === 'escalated'} onClick={() => toggle('escalated')} />
            </div>
            <SalesTable
              label="Reviews"
              f={f}
              today={w.today}
              rows={rows}
              total={w.reviews.length}
              search="Words, topic or code"
              exportName="reviews"
              part="reviews"
              rowKey={(r) => r.id}
              href={(r) => `/sales/reviews/${r.id}`}
              defaultSort={{ key: 'at', dir: 'desc' }}
              chips={chips.map((c) => ({ ...c, count: base.filter(tests[c.value] ?? ((r) => reviewStatus(r) === c.value)).length }))}
              selects={[
                { name: 'villa', label: 'Property', options: villaOptions(w, 'All properties') },
                { name: 'platform', label: 'Platform', options: options(PLATFORM.map, 'All platforms') },
                { name: 'sentiment', label: 'Sentiment', options: options(SENTIMENT.map, 'Any sentiment') },
              ]}
              extra={
                <>
                  <Input aria-label="Received from" type="date" value={f.get('from')} onChange={(e) => f.set({ from: e.target.value })} className="h-10" />
                  <Input aria-label="Received until" type="date" value={f.get('to')} onChange={(e) => f.set({ to: e.target.value })} className="h-10" />
                  {f.get('topic') && <Button size="sm" variant="soft" onClick={() => f.set({ topic: '' })}>Topic: {f.get('topic')}, clear</Button>}
                </>
              }
              actions={(r) => (
                <RowButtons>
                  {!r.reply && w.may('replyReview') && <DialogButton title={`Reply to ${r.code}`} label="Reply">{(close) => <><p className="mb-4 text-sm">“{r.text}”</p><ReplyForm act={act} r={r} onDone={close} /></>}</DialogButton>}
                  {!r.escalation && w.may('escalateReview') && <DialogButton title={`Send ${r.code} to a department`} label="Escalate">{(close) => <EscalateForm act={act} r={r} onDone={close} />}</DialogButton>}
                  <ReviewActions act={act} row={r} />
                </RowButtons>
              )}
              columns={[
                { key: 'code', header: 'Review', value: (r) => r.code, cell: (r) => <><span className="line-clamp-2 max-w-xs">{r.text}</span><span className="block font-mono text-xs font-normal text-muted">{r.code}</span></> },
                { key: 'platform', header: 'Platform', value: (r) => PLATFORM.map[r.platform], cell: (r) => PLATFORM.map[r.platform] },
                { key: 'villa', header: 'Property', value: (r) => w.villaName(r.villaId), cell: (r) => w.villaName(r.villaId), hide: 'xl' },
                { key: 'at', header: 'Received', value: (r) => r.at, cell: (r) => fullDay(r.at.slice(0, 10)) },
                { key: 'score', header: 'Score', align: 'right', value: (r) => r.score / PLATFORM_MAX[r.platform], cell: (r) => <Tag tone={isNegative(r) ? 'accent' : 'neutral'}>{scoreText(r)}</Tag> },
                { key: 'topic', header: 'Topic', value: (r) => r.topics.join(', '), cell: (r) => r.topics.join(', ') || 'None', hide: 'lg' },
                { key: 'sentiment', header: 'Sentiment', value: (r) => r.sentiment, cell: (r) => <Tag tone={SENTIMENT_TONE[r.sentiment]}>{SENTIMENT.map[r.sentiment]}</Tag>, hide: 'lg' },
                { key: 'sla', header: 'Reply', value: (r) => slaOf(r, now), cell: (r) => slaOf(r, now), hide: 'xl' },
                { key: 'pic', header: 'Repair PIC', value: (r) => r.escalation?.pic, cell: (r) => (r.escalation ? `${r.escalation.pic}, ${r.escalation.department}` : 'None'), hide: 'xl' },
                { key: 'status', header: 'Status', value: (r) => reviewStatus(r), cell: (r) => (late(r) ? <Tag tone="accent">Reply late</Tag> : <StatusPill tone={REVIEW_TONE[reviewStatus(r)]}>{REVIEW_STATUS.map[reviewStatus(r)]}</StatusPill>) },
              ]}
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <RatingChart w={w} reviews={base} />
              <TopicChart w={w} reviews={base} onPick={(topic) => f.set({ topic })} />
            </div>
          </div>
        )
      }}
    </SalesPage>
  )
}
