import { createOpenAI } from "@ai-sdk/openai"
import { simulateReadableStream } from "ai"
import { MockLanguageModelV3 } from "ai/test"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { COPILOT_MODEL } from "@workspace/shared/constants/copilot"
import api from "@/api"
import { env } from "@/lib/env"
import {
  createOrganization,
  type TestOrganization,
  type TestUser,
} from "@/tests/factories/auth"
import { getCreditBalance, setCreditBalance } from "@/tests/factories/credits"

vi.mock("@ai-sdk/openai", () => ({
  createOpenAI: vi.fn(),
}))

function createMockTextModel(text: string) {
  return new MockLanguageModelV3({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "text-start", id: "text-1" },
          { type: "text-delta", id: "text-1", delta: text },
          { type: "text-end", id: "text-1" },
          {
            type: "finish",
            finishReason: { unified: "stop", raw: undefined },
            logprobs: undefined,
            usage: {
              inputTokens: {
                total: 100_000,
                noCache: 80_000,
                cacheRead: 20_000,
                cacheWrite: undefined,
              },
              outputTokens: {
                total: 50_000,
                text: 50_000,
                reasoning: undefined,
              },
            },
          },
        ],
      }),
    }),
  })
}

describe("copilot", () => {
  let org: TestOrganization
  let admin: TestUser
  let originalIsCloud: boolean
  let originalOpenAiKey: string

  beforeEach(async () => {
    originalIsCloud = env.IS_CLOUD
    originalOpenAiKey = env.OPENAI_API_KEY
    env.OPENAI_API_KEY = "test-openai-key"

    org = await createOrganization({ creditBalance: 10 })
    admin = await org.as("admin")
  })

  afterEach(() => {
    env.IS_CLOUD = originalIsCloud
    env.OPENAI_API_KEY = originalOpenAiKey
    vi.clearAllMocks()
  })

  it("creates, lists, renames, and deletes conversations", async () => {
    const created = await admin.api.post("/api/copilot/conversations", {
      body: { title: "First conversation" },
    })
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      title: "First conversation",
    })

    const second = await admin.api.post("/api/copilot/conversations", {
      body: {},
    })
    expect(second.status).toBe(201)

    const list = await admin.api.get("/api/copilot/conversations")
    expect(list.status).toBe(200)
    expect(list.body).toHaveLength(2)

    const updated = await admin.api.patch(
      `/api/copilot/conversations/${created.body.id}`,
      {
        body: { title: "Renamed conversation" },
      }
    )
    expect(updated.status).toBe(200)
    expect(updated.body.title).toBe("Renamed conversation")

    const detail = await admin.api.get(
      `/api/copilot/conversations/${created.body.id}`
    )
    expect(detail.status).toBe(200)
    expect(detail.body.messages).toEqual([])

    const deleted = await admin.api.delete(
      `/api/copilot/conversations/${created.body.id}`
    )
    expect(deleted.status).toBe(200)
    expect(deleted.body).toEqual({ id: created.body.id })

    const afterDelete = await admin.api.get(
      `/api/copilot/conversations/${created.body.id}`
    )
    expect(afterDelete.status).toBe(404)
  })

  it("isolates conversations per user and per organization", async () => {
    const teammate = await org.addMember("admin")
    const otherOrg = await createOrganization()
    const outsider = await otherOrg.as("owner")

    const created = await admin.api.post("/api/copilot/conversations", {
      body: { title: "Private conversation" },
    })
    const conversationId = created.body.id

    expect((await teammate.api.get("/api/copilot/conversations")).body).toEqual(
      []
    )
    expect(
      (await teammate.api.get(`/api/copilot/conversations/${conversationId}`))
        .status
    ).toBe(404)
    expect(
      (
        await teammate.api.patch(
          `/api/copilot/conversations/${conversationId}`,
          { body: { title: "Hijacked" } }
        )
      ).status
    ).toBe(404)
    expect(
      (
        await teammate.api.delete(
          `/api/copilot/conversations/${conversationId}`
        )
      ).status
    ).toBe(404)

    expect(
      (await outsider.api.get(`/api/copilot/conversations/${conversationId}`))
        .status
    ).toBe(404)
    expect(
      (
        await outsider.api.delete(
          `/api/copilot/conversations/${conversationId}`
        )
      ).status
    ).toBe(404)
  })

  it("blocks chat when credits are exhausted in cloud mode or OpenAI is unconfigured", async () => {
    const created = await admin.api.post("/api/copilot/conversations", {
      body: {},
    })

    env.OPENAI_API_KEY = ""
    const unconfigured = await admin.api.post(
      `/api/copilot/conversations/${created.body.id}/chat`,
      {
        body: {
          messages: [
            {
              id: crypto.randomUUID(),
              role: "user",
              parts: [{ type: "text", text: "Hello" }],
            },
          ],
        },
      }
    )
    expect(unconfigured.status).toBe(400)

    env.OPENAI_API_KEY = "test-openai-key"
    env.IS_CLOUD = true
    await setCreditBalance(org.id, 0)

    const outOfCredits = await admin.api.post(
      `/api/copilot/conversations/${created.body.id}/chat`,
      {
        body: {
          messages: [
            {
              id: crypto.randomUUID(),
              role: "user",
              parts: [{ type: "text", text: "Hello" }],
            },
          ],
        },
      }
    )

    expect(outOfCredits.status).toBe(402)
  })

  it("streams responses, persists messages, deducts credits, and saves thumbs feedback", async () => {
    env.IS_CLOUD = true
    const mockModel = createMockTextModel("Here are your voice agents.")
    vi.mocked(createOpenAI).mockReturnValue((() => mockModel) as never)

    const created = await admin.api.post("/api/copilot/conversations", {
      body: { title: "List my voice agents" },
    })
    const conversationId = created.body.id
    const userMessageId = crypto.randomUUID()

    const headers = new Headers(admin.headers)
    headers.set("content-type", "application/json")

    const response = await api.request(
      `/api/copilot/conversations/${conversationId}/chat`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          messages: [
            {
              id: userMessageId,
              role: "user",
              parts: [{ type: "text", text: "List my voice agents" }],
            },
          ],
        }),
      }
    )

    expect(response.status).toBe(200)
    const streamBody = await response.text()
    expect(streamBody).toContain("Here are your voice agents.")

    const detail = await admin.api.get(
      `/api/copilot/conversations/${conversationId}`
    )
    expect(detail.status).toBe(200)
    expect(detail.body.title).toBe("List my voice agents")
    expect(detail.body.messages).toHaveLength(2)
    expect(detail.body.messages[0]).toMatchObject({
      id: userMessageId,
      role: "user",
    })
    expect(detail.body.messages[1]).toMatchObject({
      role: "assistant",
      model: COPILOT_MODEL,
      inputTokens: 100_000,
      cachedInputTokens: 20_000,
      outputTokens: 50_000,
      feedback: null,
    })

    // 80k uncached * $2.50/M ($0.20) + 20k cached * $0.25/M ($0.005) + 50k output * $10/M ($0.50) = $0.705
    expect(Number(detail.body.messages[1].cost)).toBeCloseTo(0.705, 6)
    expect(await getCreditBalance(org.id)).toBeCloseTo(10 - 0.705, 5)

    const assistantMessageId = detail.body.messages[1].id
    const up = await admin.api.patch(
      `/api/copilot/conversations/${conversationId}/messages/${assistantMessageId}/feedback`,
      { body: { feedback: "up" } }
    )
    expect(up.status).toBe(200)
    expect(up.body).toEqual({ id: assistantMessageId, feedback: "up" })

    const cleared = await admin.api.patch(
      `/api/copilot/conversations/${conversationId}/messages/${assistantMessageId}/feedback`,
      { body: { feedback: null } }
    )
    expect(cleared.status).toBe(200)
    expect(cleared.body).toEqual({ id: assistantMessageId, feedback: null })

    // Cannot set feedback on a user message
    const onUser = await admin.api.patch(
      `/api/copilot/conversations/${conversationId}/messages/${userMessageId}/feedback`,
      { body: { feedback: "down" } }
    )
    expect(onUser.status).toBe(404)
  })
})
