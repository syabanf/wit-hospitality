import { CalendarClock, ClipboardList, HardHat, Hourglass, Package, ReceiptText, SlidersHorizontal, Sparkles, Wrench } from 'lucide-react'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, BedDouble, Building2, CalendarCheck, CalendarDays, ClipboardCheck, Clock, ConciergeBell, Database, DoorOpen, FileBarChart, Globe, HandCoins, House, KeyRound, LayoutList, ListChecks, MapPin, Megaphone, ScrollText, Settings, ShieldCheck, Smartphone, Tags, Target, UserRound, Users, UsersRound, Wallet, type LucideIcon } from 'lucide-react'
import { PackageSearch, Plane } from 'lucide-react'
import { LockKeyhole, MessageSquareWarning, ShieldAlert } from 'lucide-react'
import { Boxes, MoonStar, Vault } from 'lucide-react'
import { BookOpen, Coins, FileText as StatementIcon, TrendingUp, UtensilsCrossed } from 'lucide-react'
import { BookOpenCheck, CalendarX2, FilePen, Hash, ListTree, NotebookTabs, Percent, Scale, Sheet } from 'lucide-react'
import { Calculator, ChartColumnIncreasing } from 'lucide-react'
import { ClipboardCheck as CheckInIcon, MessagesSquare } from 'lucide-react'
import { CalendarRange, LayoutGrid } from 'lucide-react'
import { Gauge } from 'lucide-react'
import { FileSpreadsheet, Handshake } from 'lucide-react'
import { Landmark } from 'lucide-react'
import { AlarmClock, KeySquare } from 'lucide-react'
import { BriefcaseBusiness, FileBarChart2, LayoutDashboard, Send } from 'lucide-react'
import { Contact, Import, LayoutTemplate, Radar, Star, SquareKanban, UserCog } from 'lucide-react'
import type { Module } from '@/domain/access'
import type { Position } from '@/domain/sales/model'

export type NavCount = 'arrivals' | 'pending' | 'requests' | 'orders' | 'hr' | 'maintenance' | 'foreign' | 'enquiries' | 'incidents' | 'salesAlerts'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** The module the item belongs to; it hides when the role cannot view that module. */
  module: Module
  /** Which live count to show beside the item. */
  count?: NavCount
  countLabel?: string
  /** Shown only when the user's scope holds a hotel or mixed property. */
  hotelOnly?: boolean
  /** A second module that opens the page too: the front desk reads website enquiries without sales access. */
  orModule?: Module
  /** Shown only to these positions in the sales team. */
  positions?: readonly Position[]
}

export interface NavSection {
  label: string
  /** The small title above a run of groups; groups that share one sit under it together. */
  heading?: string
  /** Shown on the group's header row. */
  icon: LucideIcon
  /** Always open, with no header to fold: the few links everyone starts from. */
  flat?: boolean
  items: readonly NavItem[]
}

/** The two menus the sidebar switches between. */
export type NavArea = 'backoffice' | 'employee'
export const NAV_AREAS: readonly NavArea[] = ['backoffice', 'employee']
export const NAV_AREA_LABEL: Record<NavArea, string> = { backoffice: 'Back office', employee: 'Employee' }

/** The employee area: what every employee does for themselves. */
export const EMPLOYEE_SECTION: NavSection = {
  label: 'Employee area',
  icon: UserRound,
  flat: true,
  items: [
    { to: '/me/announcements', label: 'Announcements', icon: Megaphone, module: 'me' },
    { to: '/me', label: 'Home', icon: House, module: 'me' },
    { to: '/me/attendance', label: 'Attendance', icon: CalendarCheck, module: 'me' },
    { to: '/me/leave', label: 'Leave', icon: Send, module: 'me' },
    { to: '/me/overtime', label: 'Overtime', icon: Clock, module: 'me' },
    { to: '/me/loans', label: 'Loans', icon: HandCoins, module: 'me' },
    { to: '/me/payslips', label: 'Payslips', icon: Banknote, module: 'me' },
    { to: '/me/kpi', label: 'My KPI', icon: Target, module: 'me' },
    { to: '/me/team', label: 'Team shifts', icon: CalendarDays, module: 'me' },
  ],
}

export const areaOfPath = (pathname: string): NavArea => (pathname === '/me' || pathname.startsWith('/me/') ? 'employee' : 'backoffice')

/** The back office, top to bottom, one foldable group per section. Labels double as the first breadcrumb. */
export const NAV_SECTIONS: readonly NavSection[] = [
  {
    label: 'Workspace',
    icon: LayoutDashboard,
    flat: true,
    items: [
      { to: '/', label: 'Dashboard', icon: House, module: 'dashboard' },
      { to: '/guide', label: 'How to use', icon: BookOpen, module: 'dashboard' },
    ],
  },
  {
    label: 'Reservations',
    heading: 'Front office',
    icon: BedDouble,
    items: [
      { to: '/calendar', label: 'Calendar', icon: CalendarDays, module: 'booking' },
      { to: '/bookings', label: 'Bookings', icon: BedDouble, module: 'booking', count: 'arrivals', countLabel: 'arriving today' },
      { to: '/rooms', label: 'Room rack', icon: DoorOpen, module: 'booking', hotelOnly: true },
      { to: '/checkins', label: 'Online check-in', icon: CheckInIcon, module: 'booking' },
      { to: '/wake-up-calls', label: 'Wake-up calls', icon: AlarmClock, module: 'booking' },
      { to: '/keys', label: 'Key log', icon: KeySquare, module: 'booking' },
      { to: '/night-audit', label: 'Night audit', icon: MoonStar, module: 'booking' },
      { to: '/front-office/discrepancies', label: 'Room discrepancies', icon: ClipboardCheck, module: 'booking' },
      { to: '/front-office/log-book', label: 'Log book', icon: NotebookTabs, module: 'booking' },
    ],
  },
  {
    label: 'Guests',
    heading: 'Front office',
    icon: Users,
    items: [
      { to: '/guests', label: 'Guests', icon: Users, module: 'guest' },
      { to: '/guests/foreign', label: 'Foreign guests', icon: Plane, module: 'guest', count: 'foreign', countLabel: 'past 24 hours, not reported' },
      { to: '/messages', label: 'Guest messages', icon: MessagesSquare, module: 'booking' },
      { to: '/lost-found', label: 'Lost and found', icon: PackageSearch, module: 'guest' },
      { to: '/complaints', label: 'Complaints', icon: MessageSquareWarning, module: 'guest' },
      { to: '/incidents', label: 'Incidents', icon: ShieldAlert, module: 'guest', count: 'incidents', countLabel: 'high severity this week' },
      { to: '/safe-boxes', label: 'Safe boxes', icon: LockKeyhole, module: 'guest' },
    ],
  },
  {
    label: 'Services',
    heading: 'Front office',
    icon: ConciergeBell,
    items: [
      { to: '/services/orders', label: 'Room service orders', icon: UtensilsCrossed, module: 'services', count: 'orders', countLabel: 'new or late orders' },
      { to: '/services', label: 'Requests', icon: ConciergeBell, module: 'services', count: 'requests', countLabel: 'open requests' },
      { to: '/services/catalog', label: 'Service menu', icon: BookOpen, module: 'services' },
    ],
  },
  {
    label: 'Sales workspace',
    heading: 'Sales CRM',
    icon: Radar,
    items: [
      { to: '/sales/executive', label: 'Executive dashboard', icon: Gauge, module: 'sales', positions: ['gm', 'dosm', 'owner', 'admin'] },
      { to: '/sales', label: 'Sales dashboard', icon: LayoutDashboard, module: 'sales' },
    ],
  },
  {
    label: 'Sales',
    heading: 'Sales CRM',
    icon: Handshake,
    items: [
      { to: '/sales/accounts', label: 'Accounts and leads', icon: Contact, module: 'sales', orModule: 'booking', count: 'enquiries', countLabel: 'new from the website' },
      { to: '/sales/accounts/dormant', label: 'Dormant accounts', icon: Hourglass, module: 'sales' },
      { to: '/sales/activities', label: 'Activities', icon: CalendarCheck, module: 'sales' },
      { to: '/sales/follow-ups', label: 'Follow-ups', icon: ListChecks, module: 'sales' },
      { to: '/sales/pipeline', label: 'Pipeline', icon: SquareKanban, module: 'sales' },
      { to: '/sales/groups', label: 'MICE and groups', icon: UsersRound, module: 'sales' },
      { to: '/sales/diary', label: 'Function diary', icon: CalendarRange, module: 'sales' },
      { to: '/sales/contracts', label: 'Contracts', icon: FilePen, module: 'sales' },
      { to: '/sales/approvals', label: 'Sales approvals', icon: ShieldCheck, module: 'sales' },
    ],
  },
  {
    label: 'Marketing',
    heading: 'Sales CRM',
    icon: Megaphone,
    items: [
      { to: '/sales/campaigns', label: 'Campaigns', icon: Megaphone, module: 'sales' },
      { to: '/sales/reviews', label: 'Reputation', icon: Star, module: 'sales' },
    ],
  },
  {
    label: 'Management',
    heading: 'Sales CRM',
    icon: FileBarChart,
    items: [
      { to: '/sales/reports', label: 'Sales reports', icon: FileBarChart, module: 'sales' },
      { to: '/sales/action-plans', label: 'Action plans', icon: ClipboardCheck, module: 'sales' },
      { to: '/sales/schedules', label: 'Report schedules', icon: CalendarClock, module: 'sales', positions: ['gm', 'dosm', 'admin'] },
      { to: '/sales/alerts', label: 'Sales alerts', icon: ShieldAlert, module: 'sales', count: 'salesAlerts', countLabel: 'not answered yet' },
    ],
  },
  {
    label: 'Administration',
    heading: 'Sales CRM',
    icon: UserCog,
    items: [
      { to: '/sales/team', label: 'Sales team', icon: UserCog, module: 'sales', positions: ['gm', 'dosm', 'sales_manager', 'admin'] },
      { to: '/sales/permissions', label: 'Sales permissions', icon: LockKeyhole, module: 'sales', positions: ['gm', 'dosm', 'admin'] },
      { to: '/sales/settings', label: 'Sales master data', icon: SlidersHorizontal, module: 'sales', positions: ['gm', 'dosm', 'banquet', 'revenue', 'admin'] },
      { to: '/sales/templates', label: 'Quotation templates', icon: LayoutTemplate, module: 'sales', positions: ['gm', 'dosm', 'sales_manager', 'sales_executive', 'admin'] },
      { to: '/sales/targets', label: 'Targets and budget', icon: Target, module: 'sales', positions: ['gm', 'dosm', 'sales_manager', 'finance', 'admin'] },
      { to: '/sales/import', label: 'Import a sheet', icon: Import, module: 'sales', positions: ['admin'] },
      { to: '/sales/audit', label: 'Sales audit trail', icon: ScrollText, module: 'sales', positions: ['gm', 'dosm', 'admin'] },
      { to: '/sales/integrations', label: 'Integration center', icon: ArrowLeftRight, module: 'sales', positions: ['gm', 'dosm', 'revenue', 'finance', 'admin'] },
    ],
  },
  {
    label: 'Property',
    heading: 'Property',
    icon: Building2,
    items: [
      { to: '/property', label: 'Property', icon: Building2, module: 'property' },
      { to: '/property/status', label: 'Unit status board', icon: LayoutGrid, module: 'property' },
      { to: '/property/restrictions', label: 'Stay restrictions', icon: CalendarRange, module: 'property' },
      { to: '/airbnb', label: 'Airbnb', icon: Globe, module: 'airbnb' },
    ],
  },
  {
    label: 'Maintenance',
    heading: 'Property',
    icon: Wrench,
    items: [
      { to: '/maintenance', label: 'Overview', icon: Wrench, module: 'maintenance', count: 'maintenance', countLabel: 'urgent jobs open' },
      { to: '/maintenance/work-orders', label: 'Work orders', icon: ClipboardList, module: 'maintenance' },
      { to: '/housekeeping', label: 'Housekeeping', icon: Sparkles, module: 'maintenance' },
      { to: '/stock', label: 'Stock', icon: Boxes, module: 'maintenance' },
      { to: '/maintenance/preventive', label: 'Preventive plans', icon: CalendarClock, module: 'maintenance' },
      { to: '/maintenance/utilities', label: 'Utilities', icon: Gauge, module: 'maintenance' },
      { to: '/maintenance/assets', label: 'Assets', icon: Package, module: 'maintenance' },
      { to: '/maintenance/vendors', label: 'Vendors', icon: HardHat, module: 'maintenance' },
    ],
  },
  {
    label: 'Payments',
    heading: 'Finance',
    icon: Banknote,
    items: [
      { to: '/payments', label: 'Overview', icon: Banknote, module: 'payments' },
      { to: '/payments/list', label: 'All payments', icon: ReceiptText, module: 'payments' },
      { to: '/payments/receivables', label: 'Receivables', icon: Hourglass, module: 'payments' },
      { to: '/payments/payouts', label: 'Airbnb payouts', icon: Globe, module: 'payments' },
      { to: '/payments/settings', label: 'Payment policy', icon: SlidersHorizontal, module: 'payments' },
    ],
  },
  {
    label: 'Finance',
    heading: 'Finance',
    icon: Wallet,
    items: [
      { to: '/finance', label: 'Cashbox', icon: Wallet, module: 'finance' },
      { to: '/finance/cash-in', label: 'Cash in', icon: ArrowDownLeft, module: 'finance' },
      { to: '/finance/cash-out', label: 'Cash out', icon: ArrowUpRight, module: 'finance' },
      { to: '/finance/shifts', label: 'Cashier shifts', icon: Vault, module: 'finance' },
      { to: '/finance/petty-cash', label: 'Petty cash', icon: Coins, module: 'finance' },
      { to: '/villa-owners', label: 'Villa owners', icon: Handshake, module: 'finance' },
      { to: '/villa-owners/statements', label: 'Owner statements', icon: FileSpreadsheet, module: 'finance' },
      { to: '/city-ledger', label: 'City ledger', icon: Landmark, module: 'finance' },
      { to: '/approvals', label: 'Approvals', icon: ShieldCheck, module: 'approval', count: 'pending', countLabel: 'waiting for you' },
      { to: '/finance/transactions', label: 'All transactions', icon: ArrowLeftRight, module: 'finance' },
      { to: '/finance/categories', label: 'Categories', icon: Tags, module: 'finance' },
    ],
  },
  {
    label: 'Accounting',
    heading: 'Finance',
    icon: NotebookTabs,
    items: [
      { to: '/accounting', label: 'Chart of accounts', icon: ListTree, module: 'finance' },
      { to: '/accounting/transaction-codes', label: 'Transaction codes', icon: Hash, module: 'finance' },
      { to: '/accounting/tax', label: 'Tax and service', icon: Percent, module: 'finance' },
      { to: '/accounting/journals', label: 'Journals', icon: NotebookTabs, module: 'finance' },
      { to: '/accounting/ledger', label: 'General ledger', icon: BookOpenCheck, module: 'finance' },
      { to: '/accounting/trial-balance', label: 'Trial balance', icon: Scale, module: 'finance' },
      { to: '/accounting/income-statement', label: 'Income statement', icon: TrendingUp, module: 'finance' },
      { to: '/accounting/balance-sheet', label: 'Balance sheet', icon: Sheet, module: 'finance' },
      { to: '/accounting/manual', label: 'Manual journals', icon: FilePen, module: 'finance' },
      { to: '/accounting/periods', label: 'Period close', icon: CalendarX2, module: 'finance' },
    ],
  },
  {
    label: 'People',
    heading: 'Team',
    icon: UsersRound,
    items: [
      { to: '/hr', label: 'HR overview', icon: UsersRound, module: 'hr', count: 'hr', countLabel: 'requests pending' },
      { to: '/hr/employees', label: 'Employees', icon: Users, module: 'hr' },
      { to: '/hr/roster', label: 'Shift roster', icon: CalendarCheck, module: 'hr' },
      { to: '/hr/attendance', label: 'Attendance', icon: ClipboardCheck, module: 'hr' },
      { to: '/hr/leave', label: 'Leave', icon: ListChecks, module: 'hr' },
      { to: '/hr/overtime', label: 'Overtime', icon: Clock, module: 'hr' },
      { to: '/hr/loans', label: 'Loans', icon: HandCoins, module: 'hr' },
      { to: '/hr/kpi', label: 'KPI reviews', icon: Target, module: 'hr' },
      { to: '/hr/announcements', label: 'Announcements', icon: Megaphone, module: 'hr' },
      { to: '/payroll', label: 'Payroll', icon: Banknote, module: 'payroll' },
    ],
  },
  {
    label: 'Owner',
    heading: 'Insights',
    icon: TrendingUp,
    items: [
      { to: '/owner', label: 'Performance', icon: TrendingUp, module: 'reports' },
      { to: '/owner/statement', label: 'Owner statement', icon: StatementIcon, module: 'reports' },
    ],
  },
  {
    label: 'Reports',
    heading: 'Insights',
    icon: FileBarChart2,
    items: [
      { to: '/reports', label: 'Reports', icon: FileBarChart, module: 'reports' },
      { to: '/revenue', label: 'Revenue', icon: ChartColumnIncreasing, module: 'reports' },
      { to: '/revenue/budget', label: 'Budget', icon: Calculator, module: 'reports' },
    ],
  },
  {
    label: 'Master data',
    heading: 'Setup',
    icon: Database,
    items: [
      { to: '/master', label: 'Overview', icon: Database, module: 'master' },
      { to: '/master/locations', label: 'Locations', icon: MapPin, module: 'master' },
      { to: '/master/villas', label: 'Villas', icon: Building2, module: 'master' },
      { to: '/master/room-types', label: 'Room types', icon: LayoutList, module: 'master' },
      { to: '/master/units', label: 'Units', icon: DoorOpen, module: 'master' },
      { to: '/master/airbnb-accounts', label: 'Airbnb accounts', icon: Globe, module: 'master' },
      { to: '/master/listings', label: 'Listings', icon: Globe, module: 'master' },
      { to: '/master/cash-accounts', label: 'Cash accounts', icon: Wallet, module: 'master' },
      { to: '/master/categories', label: 'Categories', icon: Tags, module: 'master' },
      { to: '/master/approval-rules', label: 'Approval rules', icon: ShieldCheck, module: 'approval' },
      { to: '/master/shifts', label: 'Shifts', icon: Clock, module: 'hr' },
    ],
  },
  {
    label: 'Access',
    heading: 'Setup',
    icon: KeyRound,
    items: [
      { to: '/access/users', label: 'Users', icon: KeyRound, module: 'access' },
      { to: '/access/roles', label: 'Roles and permissions', icon: ShieldCheck, module: 'access' },
      { to: '/access/audit', label: 'Audit trail', icon: ScrollText, module: 'access' },
    ],
  },
  { label: 'Apps', heading: 'Setup', icon: BriefcaseBusiness, flat: true, items: [{ to: '/m', label: 'Front desk app', icon: Smartphone, module: 'dashboard' }] },
]

export const SETTINGS_ITEM: NavItem = { to: '/settings', label: 'Settings', icon: Settings, module: 'dashboard' }

const ALL = [...[...NAV_SECTIONS, EMPLOYEE_SECTION].flatMap((s) => s.items.map((item) => ({ section: s.label, item }))), { section: 'Account', item: SETTINGS_ITEM }]

const DETAIL_LABEL: Record<string, string> = {
  '/me/requests': 'Requests',
  '/guide/system': 'System map',
  '/property/new': 'New property',
  '/bookings/new': 'New booking',
  '/bookings/groups': 'Group bookings',
  '/bookings/groups/new': 'New group',
  '/finance/transactions/new': 'New entry',
  '/finance/transfer': 'Cash transfer',
  '/hr/employees/new': 'New employee',
  '/maintenance/work-orders/new': 'New work order',
  '/housekeeping/checks/new': 'New inventory check',
  '/services/orders/new': 'New order',
  '/services/qr': 'Room QR cards',
  '/payroll/settings': 'Payroll settings',
  '/messages/settings': 'Templates',
  '/accounting/manual/new': 'New manual journal',
  '/sales/accounts/new': 'New lead',
  '/sales/contracts/new': 'New contract',
  '/sales/action-plans/new': 'New action plan',
  '/sales/activities/new': 'Plan an activity',
  '/sales/campaigns/new': 'New campaign',
  '/sales/groups/new': 'New group enquiry',
  '/sales/pipeline/new': 'New deal',
  '/sales/reviews/new': 'Record a review',
  '/sales/schedules/new': 'New schedule',
  '/sales/team/new': 'Add a person',
  '/sales/templates/new': 'New template',
  '/incidents/new': 'Log an incident',
  '/complaints/new': 'Log a complaint',
  '/lost-found/new': 'Log a find',
  '/safe-boxes/new': 'Add a box',
  '/guests/new': 'New guest',
  '/services/new': 'New request',
  '/services/catalog/new': 'New menu item',
  '/services/catalog/partners/new': 'New partner',
  '/hr/loans/new': 'New loan',
  '/hr/leave/new': 'New leave request',
  '/hr/overtime/new': 'New overtime',
  '/hr/attendance/new': 'Record attendance',
  '/hr/kpi/new': 'New review',
  '/hr/announcements/new': 'New notice',
  '/maintenance/assets/new': 'New asset',
  '/maintenance/vendors/new': 'New vendor',
  '/maintenance/preventive/new': 'New plan',
  '/maintenance/utilities/meters/new': 'New meter',
  '/stock/items/new': 'New stock item',
  '/villa-owners/owners/new': 'New owner',
  '/villa-owners/contracts/new': 'New contract',
  '/city-ledger/new': 'New account',
  '/finance/accounts/new': 'New account',
  '/finance/categories/new': 'New category',
  '/accounting/transaction-codes/new': 'New code',
  '/access/users/new': 'New login',
  '/property/restrictions/new': 'New restriction',
  '/property/locations/new': 'New location',
  '/property/villas/new': 'New villa',
  '/property/room-types/new': 'New room type',
  '/property/units/new': 'New unit',
  '/airbnb/accounts/new': 'New Airbnb account',
  '/airbnb/listings/new': 'New listing',
  '/master/locations/new': 'New location',
  '/master/villas/new': 'New villa',
  '/master/room-types/new': 'New room type',
  '/master/units/new': 'New unit',
  '/master/airbnb-accounts/new': 'New Airbnb account',
  '/master/listings/new': 'New listing',
  '/master/cash-accounts/new': 'New cash account',
  '/master/categories/new': 'New category',
  '/master/approval-rules/new': 'New approval rule',
  '/maintenance/preventive/template': 'Plans from a template',
  '/maintenance/utilities/reading': 'Record a reading',
  '/housekeeping/new-task': 'New task',
  '/housekeeping/settings': 'Quota and standards',
  '/housekeeping/send': 'Send to laundry',
  '/housekeeping/return': 'Laundry return',
  '/housekeeping/discard': 'Discard linen',
  '/housekeeping/par': 'Linen par',
  '/stock/receive': 'Receive stock',
  '/stock/issue': 'Issue stock',
  '/stock/transfer': 'Transfer stock',
  '/stock/write_off': 'Write off stock',
  '/stock/count': 'Count stock',
}

/** Section, page and the detail label below it (a record, a form), for the header breadcrumb. */
export function locate(pathname: string) {
  const matches = ALL.filter(({ item }) => (item.to === '/' ? pathname === '/' : pathname === item.to || pathname.startsWith(`${item.to}/`)))
  const match = matches.sort((a, b) => b.item.to.length - a.item.to.length)[0]
  if (!match) return null
  const detail = pathname === match.item.to ? null : (DETAIL_LABEL[pathname] ?? 'Details')
  return { section: match.section, page: match.item, detail }
}

/** Whether a nav item is the active one; longer paths win, so Cashbox is not lit on Transactions. */
export const isActivePath = (item: NavItem, pathname: string) => locate(pathname)?.page.to === item.to
