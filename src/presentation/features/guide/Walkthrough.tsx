import { lazy, Suspense } from 'react'
import { Outlet } from 'react-router'
import { useWalkthrough } from './useWalkthrough'

const Panel = lazy(() => import('./WalkthroughPanel'))

/** Around every route, so a flow can lead from the console to the phone app and the guest pages. The guide's text loads only once someone follows a flow. */
export function WithWalkthrough() {
  const following = useWalkthrough() !== null
  return (
    <>
      <Outlet />
      {following && (
        <Suspense fallback={null}>
          <Panel />
        </Suspense>
      )}
    </>
  )
}
