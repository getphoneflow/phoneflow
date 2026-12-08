export const statement: Record<string, readonly string[]> = {
  agent: ["create", "read", "update", "delete"],
  phoneNumber: ["create", "read", "update", "delete"],
  calls: ["create", "read"],
  knowledgeBase: ["create", "read", "delete"],
  callExtraction: ["create", "read", "update", "delete"],
  contact: ["read"],
  webhook: ["create", "read", "update", "delete"],
}
