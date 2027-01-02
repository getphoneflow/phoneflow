import { createAccessControl } from "better-auth/plugins/access"
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access"

const statement = {
  ...defaultStatements,
  agent: ["create", "read", "update", "delete"],
  phoneNumber: ["create", "read", "update", "delete"],
  calls: ["create", "read"],
  billing: ["purchase"],
  knowledgeBase: ["create", "read", "delete"],
  callExtraction: ["create", "read", "update", "delete"],
  apiKey: ["create", "read", "update", "delete"],
  analytics: ["create", "read", "update", "delete"],
  webhook: ["create", "read", "update", "delete"],
  copilot: ["use"],
}

export const ac = createAccessControl(statement)

export const owner = ac.newRole({
  ...ownerAc.statements,
  agent: ["create", "read", "update", "delete"],
  phoneNumber: ["create", "read", "update", "delete"],
  calls: ["create", "read"],
  billing: ["purchase"],
  knowledgeBase: ["create", "read", "delete"],
  callExtraction: ["create", "read", "update", "delete"],
  apiKey: ["create", "read", "update", "delete"],
  analytics: ["create", "read", "update", "delete"],
  webhook: ["create", "read", "update", "delete"],
  copilot: ["use"],
})

export const defaultOrganizationRoles = {
  admin: {
    displayName: "Admin",
    permission: {
      ...adminAc.statements,
      agent: ["create", "read", "update", "delete"],
      phoneNumber: ["create", "read", "update", "delete"],
      calls: ["create", "read"],
      billing: ["purchase"],
      knowledgeBase: ["create", "read", "delete"],
      callExtraction: ["create", "read", "update", "delete"],
      apiKey: ["create", "read", "update", "delete"],
      analytics: ["create", "read", "update", "delete"],
      webhook: ["create", "read", "update", "delete"],
      copilot: ["use"],
    },
  },
  member: {
    displayName: "Member",
    permission: {
      ...memberAc.statements,
    },
  },
}
