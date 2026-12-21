import type { SalesCommand } from './commands'
import { labels, type Position, type SalesState } from './model'

export const RESOURCE = labels({ accounts: 'Accounts', activities: 'Activities', pipeline: 'Pipeline', groups: 'Groups and events', contracts: 'Contracts', campaigns: 'Campaigns', reviews: 'Reputation', reports: 'Reports and alerts', admin: 'Administration' })
export type Resource = keyof typeof RESOURCE.map
export const PERMIT = labels({ read: 'Read', create: 'Create', update: 'Update', approve: 'Approve', export: 'Export' })
export type Permit = keyof typeof PERMIT.map
export const DATA_SCOPE = labels({ own: 'Own records', team: 'Own and team', all: 'All in their properties' })
export type DataScope = keyof typeof DATA_SCOPE.map

/** The commands behind each cell of the matrix. Reading and exporting have no command of their own. */
const CELLS: Record<Resource, Partial<Record<Permit, readonly SalesCommand[]>>> = {
  accounts: {
    create: ['createLead', 'addContact', 'importLeads', 'requestMerge'],
    update: ['editAccount', 'editContact', 'removeContact', 'qualifyAccount', 'requestCredit', 'planReactivation', 'finishReactivation', 'closeAccount', 'reopenAccount', 'deleteAccount'],
    approve: ['assignOwner', 'mergeAccounts', 'dismissMerge', 'decideCredit'],
  },
  activities: {
    create: ['planActivity', 'submitWeek', 'claimExpense'],
    update: ['checkIn', 'logOutcome', 'completeFollowUp', 'moveFollowUp', 'editActivity', 'saveActivityDraft', 'deleteActivity'],
    approve: ['reviewWeek', 'decideExpense'],
  },
  pipeline: {
    create: ['createOpportunity'],
    update: ['recordAvailability', 'saveQuote', 'sendProposal', 'negotiate', 'holdOption', 'winOpportunity', 'loseOpportunity', 'editOpportunity', 'deleteOpportunity'],
    approve: ['decideDiscount'],
  },
  groups: {
    create: ['createGroup', 'holdSpace', 'addPayment', 'addRooming', 'importRooming', 'saveBeo'],
    update: ['saveDisplacement', 'releaseSpace', 'holdGroup', 'receivePayment', 'attachGroupContract', 'confirmGroup', 'signBeo', 'removeRooming', 'cutOff', 'recordAttrition', 'actualizeGroup', 'invoiceGroup', 'closeGroup', 'editGroup', 'linkGroup', 'deleteGroup', 'editHold', 'editPayment', 'removePayment', 'editRooming', 'syncRooming'],
    approve: ['decideDisplacement', 'cancelGroup'],
  },
  contracts: { create: ['createContract', 'reviseContract'], update: ['editContract', 'submitContract', 'activateContract', 'deleteContract', 'syncContract'], approve: ['approveContract', 'returnContract'] },
  campaigns: { create: ['createCampaign', 'recordResults', 'handOffLead'], update: ['startCampaign', 'endCampaign', 'evaluateCampaign', 'editCampaign', 'deleteCampaign', 'deleteResult'], approve: ['approveCampaign'] },
  reviews: { create: ['addReview', 'replyReview'], update: ['escalateReview', 'resolveReview', 'editReview', 'tagReview', 'deleteReview'] },
  reports: {
    create: ['addActionPlan', 'saveSchedule'],
    update: ['resolveAlert', 'acknowledgeAlert', 'escalateAlert', 'completeActionPlan', 'editActionPlan', 'deleteActionPlan', 'editSchedule', 'deleteSchedule', 'toggleSchedule', 'runSchedule'],
    approve: ['reassignAlert'],
  },
  admin: { update: ['saveTargets', 'saveSettings', 'saveSeat', 'saveSpace', 'saveMaster', 'deleteMaster', 'deleteSpace', 'deleteSeat', 'syncConnector', 'retryRun', 'saveMapping', 'deleteMapping', 'saveTemplate', 'setDefaultTemplate', 'deleteTemplate'] },
}
const CELL_OF = new Map(RESOURCE.keys.flatMap((r) => PERMIT.keys.flatMap((a) => (CELLS[r][a] ?? []).map((c) => [c, `${r}|${a}`] as const))))
export const commandsOf = (resource: Resource, permit: Permit) => CELLS[resource][permit] ?? []
/** Reading and exporting apply everywhere; the rest only where the flow has such a step. */
export const hasCell = (resource: Resource, permit: Permit) => permit === 'read' || permit === 'export' || commandsOf(resource, permit).length > 0

/** What the matrix changed for a command; undefined leaves the default of the flow. */
export const override = (permits: SalesState['permits'], position: Position, command: SalesCommand) => {
  const cell = CELL_OF.get(command)
  return cell ? permits[position]?.[cell] : undefined
}
const defaultFlag = (position: Position, permit: 'read' | 'export') => permit === 'read' || position !== 'sales_executive'
export const flag = (permits: SalesState['permits'], position: Position, resource: Resource, permit: 'read' | 'export') => position === 'admin' || (permits[position]?.[`${resource}|${permit}`] ?? defaultFlag(position, permit))
export const scopeOf = (scopes: SalesState['scopes'], position: Position): DataScope => scopes[position] ?? (position === 'sales_executive' ? 'own' : position === 'sales_manager' ? 'team' : 'all')
