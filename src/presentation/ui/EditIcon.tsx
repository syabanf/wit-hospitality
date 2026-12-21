import { Link } from 'react-router'
import { Pencil } from 'lucide-react'
import { buttonStyles } from './buttonStyles'

/** The pencil at the end of a list row; it opens the record's page. */
export const EditIcon = ({ to, name }: { to: string; name: string }) => (
  <Link to={to} aria-label={`Edit ${name}`} onClick={(e) => e.stopPropagation()} className={buttonStyles({ variant: 'ghost', size: 'icon-sm' })}>
    <Pencil aria-hidden className="size-4" />
  </Link>
)
