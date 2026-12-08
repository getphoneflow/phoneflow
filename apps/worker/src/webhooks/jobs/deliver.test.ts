import { createHmac, randomBytes } from "node:crypto"
import { UnrecoverableError } from "bullmq"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { WebhookTargetResponse } from "@workspace/shared/api/webhooks/types"
import type { DeliverWebhookPayload } from "@workspace/shared/jobs/webhooks/types"
import { api } from "@/lib/api"
import { deliver } from "./deliver"

vi.mock("@/lib/api", () => import("@/tests/mocks/api"))

const endpointId = "11111111-1111-4111-8111-111111111111"
const key = randomBytes(32)
const secret = `whsec_${key.toString("base64")}`
const event = {
  id: "22222222-2222-4222-8222-222222222222",
  type: "call.ended",
  createdAt: "2026-12-07T10:00:00.000Z",
  data: { id: "33333333-3333-4333-8333-333333333333", status: "completed" },
}
const target: WebhookTargetResponse = {
  skip: false,
  url: "https://hooks.example.com/webhook/abc",
  secret,
  headers: [
    { key: "Authorization", value: "Bearer secret-token" },
    { key: "Webhook-Signature", value: "v1,forged" },
  ],
}

const fetchMock = vi.fn<typeof fetch>()

function run() {
  return deliver({ endpointId, event } as unknown as DeliverWebhookPayload)
}

describe("deliver", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock)
    vi.mocked(api.get).mockResolvedValue(target)
  })

  it("posts the signed event to the endpoint", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    await run()

    expect(api.get).toHaveBeenCalledWith(`/webhooks/${endpointId}/target`)
    const [url, init] = fetchMock.mock.calls[0]
    const body = JSON.stringify(event)
    const headers = Object.fromEntries(new Headers(init?.headers))
    expect(url).toBe(target.url)
    expect(init).toMatchObject({ method: "POST", body, redirect: "manual" })
    expect(headers["content-type"]).toBe("application/json")
    expect(headers["user-agent"]).toBe("Phoneflow-Webhooks/1.0")
    expect(headers.authorization).toBe("Bearer secret-token")
    expect(headers["webhook-id"]).toBe(event.id)
    const signed = `${event.id}.${headers["webhook-timestamp"]}.${body}`
    expect(headers["webhook-signature"]).toBe(
      `v1,${createHmac("sha256", key).update(signed).digest("base64")}`
    )
    expect(
      Math.abs(Number(headers["webhook-timestamp"]) - Date.now() / 1000)
    ).toBeLessThan(5)
  })

  it("does nothing when the endpoint is disabled or deleted", async () => {
    vi.mocked(api.get).mockResolvedValue({ skip: true })

    await run()

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([500, 503, 408, 429])("throws to retry on %i", async (status) => {
    fetchMock.mockResolvedValue(new Response("busy", { status }))

    const error = await run().catch((err: unknown) => err)

    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(UnrecoverableError)
  })

  it("retries timeouts and network errors", async () => {
    fetchMock.mockRejectedValueOnce(
      new DOMException("The operation timed out", "TimeoutError")
    )
    await expect(run()).rejects.not.toBeInstanceOf(UnrecoverableError)

    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"))
    await expect(run()).rejects.toThrow("fetch failed")
  })

  it("fails without retrying on other 4xx and redirects", async () => {
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 404 }))
    await expect(run()).rejects.toBeInstanceOf(UnrecoverableError)

    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: "/" } })
    )
    await expect(run()).rejects.toBeInstanceOf(UnrecoverableError)
  })
})
