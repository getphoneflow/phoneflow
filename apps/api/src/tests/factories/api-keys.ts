import type { TestUser } from "@/tests/factories/auth"

export async function createApiKey(
  user: TestUser,
  permissions: Record<string, string[]>
): Promise<string> {
  const res = await user.api.post("/api/api-keys", {
    body: { name: "Test", permissions },
  })
  return res.body.key
}
