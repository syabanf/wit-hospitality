import { Link, useParams } from 'react-router'
import type { SalesWorkspace } from '@/application/sales'
import { REPLY_HOURS } from '@/domain/sales/figures'
import { DEPARTMENTS, PLATFORM, REVIEW_STATUS, SENTIMENT, type Review, type Sentiment } from '@/domain/sales/model'
import { hoursSince, reviewStatus } from '@/domain/sales/rules'
import { fullDay } from '@/lib/dates'
import { StatusPill, Tag } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { FactGrid, Headline } from '../../ui/Headline'
import { PageBar } from '../../ui/PageBar'
import { when } from '../relations/shared'
import { Missing } from '../../ui/States'
import { CommandForm, Panel, SalesPage } from './kit'
import { readTopics } from './recordFields'
import { ReviewActions } from './records'
import { options, REVIEW_TONE, scoreText, SENTIMENT_TONE, type SalesAct } from './useSales'

/** S25, one review: the reply, the tags, and the repair a department makes. */
export default function ReviewPage() {
  const { id = '' } = useParams()
  return (
    <SalesPage>
      {(w, act) => {
        const r = w.reviews.find((x) => x.id === id)
        return (
          <>
            <PageBar fallback="/sales/reviews" label="Reputation" actions={r && <ReviewActions act={act} row={r} page />} />
            {r ? <Detail w={w} act={act} r={r} /> : <Missing what="review" />}
          </>
        )
      }}
    </SalesPage>
  )
}

function Detail({ w, act, r }: { w: SalesWorkspace; act: SalesAct; r: Review }) {
  const e = r.escalation
  const waited = hoursSince(r.at, r.reply?.at ?? `${w.today}T23:59:59`)
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-muted">{r.code}</p>
            <Headline>{`${PLATFORM.map[r.platform]}, ${scoreText(r)}`}</Headline>
          </div>
          <div className="flex gap-2">
            <Tag tone={SENTIMENT_TONE[r.sentiment]}>{SENTIMENT.map[r.sentiment]}</Tag>
            <StatusPill tone={REVIEW_TONE[reviewStatus(r)]}>{REVIEW_STATUS.map[reviewStatus(r)]}</StatusPill>
          </div>
        </div>
        <p className="my-4 text-base">“{r.text}”</p>
        <FactGrid
          className="grid-cols-2 lg:grid-cols-4"
          facts={[
            ['Property', w.villaName(r.villaId)],
            ['Received', when(r.at)],
            ['Topics', r.topics.join(', ') || 'None'],
            ['Reply', r.reply ? (waited <= REPLY_HOURS ? 'In time' : `After ${waited} hours`) : waited > REPLY_HOURS ? 'Late' : 'Due within 24 hours'],
            ['Company', r.accountId ? <Link key="company" to={`/sales/accounts/${r.accountId}`} className="text-accent-text hover:underline">{w.accountName(r.accountId)}</Link> : 'None'],
          ]}
        />
      </Card>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Panel title="Reply">
          {r.reply ? (
            <p className="text-sm">{r.reply.text}<span className="mt-1 block text-xs text-muted">{r.reply.by}, {when(r.reply.at)}</span></p>
          ) : w.may('replyReview') ? (
            <ReplyForm act={act} r={r} />
          ) : (
            <p className="text-sm text-muted">Marketing answers this review.</p>
          )}
        </Panel>
        <Panel title="Repair">
          {e ? (
            <>
              <FactGrid className="mb-4 grid-cols-2" facts={[['Department', e.department], ['PIC', e.pic], ['Sent', when(e.at)], ['Fixed', e.resolvedAt ? when(e.resolvedAt) : 'Open'], ['Action taken', e.action || 'Not yet']]} />
              {!e.resolvedAt && <CommandForm act={act} command="resolveReview" id={r.id} submit="Mark fixed" done="Repair closed" fields={[{ name: 'action', label: 'What was fixed', wide: true }]} input={(v) => ({ id: r.id, action: v.text('action') })} />}
            </>
          ) : w.may('escalateReview') ? (
            <EscalateForm act={act} r={r} />
          ) : (
            <p className="text-sm text-muted">No repair asked for.</p>
          )}
        </Panel>
        {w.may('tagReview') && (
          <Panel title="Sentiment and topics">
            <p className="mb-4 text-sm text-muted">The first tags are simulated. Correct them here.</p>
            <CommandForm act={act} command="tagReview" variant="card" submit="Save tags" done="Tags saved" fields={[{ name: 'sentiment', label: 'Sentiment', type: 'select', options: options(SENTIMENT.map), value: r.sentiment }, { name: 'topics', label: 'Topics', value: r.topics.join(', '), hint: 'Separate them with commas.' }]} input={(v) => ({ id: r.id, sentiment: v.pick<Sentiment>('sentiment'), topics: readTopics(v) })} />
          </Panel>
        )}
        {r.accountId && (
          <Panel title="Company of the guest">
            <p className="text-sm">
              <Link to={`/sales/accounts/${r.accountId}`} className="font-medium text-accent-text hover:underline">{w.accountName(r.accountId)}</Link> belongs to {w.seatName(w.accounts.find((a) => a.id === r.accountId)?.ownerId ?? null)}, who calls them by {fullDay(r.at.slice(0, 10))} plus one working day.
            </p>
          </Panel>
        )}
      </div>
    </div>
  )
}

interface FormProps {
  act: SalesAct
  r: Review
  onDone?: () => void
}

export function ReplyForm({ act, r, onDone }: FormProps) {
  return (
    <>
      <p className="mb-3 text-sm text-muted">Post it on {PLATFORM.map[r.platform]} yourself. The console keeps a copy and sends nothing.</p>
      <CommandForm act={act} command="replyReview" id={r.id} submit="Save reply" done="Reply saved" onDone={onDone} fields={[{ name: 'text', label: 'Reply', type: 'textarea' }]} input={(v) => ({ id: r.id, text: v.text('text') })} />
    </>
  )
}

export function EscalateForm({ act, r, onDone }: FormProps) {
  return <CommandForm act={act} command="escalateReview" id={r.id} variant="card" submit="Send to department" done="Sent to the department" onDone={onDone} fields={[{ name: 'department', label: 'Department', type: 'select', options: DEPARTMENTS.map((x) => ({ value: x, label: x })) }, { name: 'pic', label: 'Who fixes it', hint: 'Within 48 hours.' }]} input={(v) => ({ id: r.id, department: v.text('department'), pic: v.text('pic') })} />
}
