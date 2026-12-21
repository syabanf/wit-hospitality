import { useNavigate } from 'react-router'

/** Returns to wherever the user came from, or to `fallback` when the page opened directly. */
export function useGoBack(fallback: string) {
  const navigate = useNavigate()
  return () => void (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }))
}
