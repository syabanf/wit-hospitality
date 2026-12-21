import { Timeline } from '../relations/Timeline'
import { GroupShell } from './GroupShell'
import { Panel } from './kit'

export default function GroupHistoryPage() {
  return (
    <GroupShell part="history">
      {({ g }) => (
        <Panel title="History">
          <Timeline entries={g.history} />
        </Panel>
      )}
    </GroupShell>
  )
}
