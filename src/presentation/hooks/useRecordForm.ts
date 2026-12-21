import { useParams } from 'react-router'
import { useToast, type ToastInput } from '../ui/useToast'
import { useGoBack } from './useGoBack'

/** A record's own page: `/list/new` adds one and returns to the list, `/list/:id` saves and stays. */
export function useRecordForm(fallback: string, reload: () => void) {
  const { id = null } = useParams()
  const toast = useToast()
  const back = useGoBack(fallback)
  function saved(note: ToastInput) {
    toast(note)
    if (id) reload()
    else back()
  }
  return { id, back, saved }
}
