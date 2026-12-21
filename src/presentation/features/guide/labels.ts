import { ROLE_LABEL, ROLES, type Role } from '@/domain/access'
import { ACTOR_LABEL, type GuideActor } from '@/application/guide'

export const actorLabel = (a: GuideActor) => ((ROLES as readonly string[]).includes(a) ? ROLE_LABEL[a as Role] : ACTOR_LABEL[a as 'guest' | 'system'])
