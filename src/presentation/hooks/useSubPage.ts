import { useLocation } from 'react-router'
import { useGoBack } from './useGoBack'

/** The part of the address below a list, such as `new` in `/incidents/new`: the list page then shows that form alone. */
export function useSubPage(list: string) {
  const { pathname } = useLocation()
  return { sub: pathname.startsWith(`${list}/`) ? pathname.slice(list.length + 1) : '', back: useGoBack(list) }
}
