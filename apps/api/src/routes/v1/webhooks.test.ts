import { beforeEach, describe, expect, it } from "vitest"

import { db } from "@workspace/db/client"
import { decrypt } from "@/lib/encryption"
import { type Api, createApi } from "@/tests/api"
import { createAgent } from "@/tests/factories/agents"
import { createApiKey } from "@/tests/factories/api-keys"
import {
  createOrganization,
  type TestOrganization,
} from "@/tests/factories/auth"
import { createWebhookEndpoint } from "@/tests/factories/webhooks"

async function apiFor(
  org: TestOrganization,
  permissions: Record<string, string[]>
) {
  return createApi({
    headers: {
      "x-api-key": await createApiKey(await org.as("owner"), permissions),
    },
  })
}

describe("public API webhooks", () => {
  let org: TestOrganization
  let client: Api

  beforeEach(async () => {
    org = await createOrganization()
    client = await apiFor(org, {
      webhook: ["create", "read", "delete"],
    })
  })

  it("creates, lists, gets and deletes a webhook", async () => {
    const agent = await createAgent(org.id)

    const created = await client.post("/v1/webhooks", {
      body: {
        name: "Update CRM",
        url: "https://hooks.example.com/webhook/abc",
        events: [
          "call.extraction_completed",
          "call.ended",
          "call.extraction_completed",
        ],
        agentIds: [agent.id],
        headers: [{ key: "Authorization", value: "Bearer secret-token" }],
      },
    })

    expect(created.status).toBe(201)
    expect(created.body).toEqual({
      id: expect.any(String),
      name: "Update CRM",
      url: "https://hooks.example.com/webhook/abc",
      events: ["call.extraction_completed", "call.ended"],
      agentIds: [agent.id],
      headers: [{ key: "Authorization", value: "Bearer secret-token" }],
      enabled: true,
      secret: expect.stringMatching(/^whsec_/),
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    })

    const stored = await db.query.webhookEndpointsTable.findFirst({
      where: { id: created.body.id },
    })
    expect(stored?.secret).not.toBe(created.body.secret)
    expect(decrypt(stored?.secret ?? "")).toBe(created.body.secret)
    expect(stored?.headers[0].value).not.toBe("Bearer secret-token")
    expect(decrypt(stored?.headers[0].value ?? "")).toBe("Bearer secret-token")

    const { secret: _, ...webhook } = created.body
    expect((await client.get("/v1/webhooks")).body).toEqual([webhook])
    expect((await client.get(`/v1/webhooks/${webhook.id}`)).body).toEqual(
      webhook
    )

    const deleted = await client.delete(`/v1/webhooks/${webhook.id}`)
    expect(deleted.body).toEqual({ id: webhook.id })
    expect((await client.get(`/v1/webhooks/${webhook.id}`)).status).toBe(404)
    expect((await client.delete(`/v1/webhooks/${webhook.id}`)).status).toBe(404)
  })

  it("defaults to all agents", async () => {
    const res = await client.post("/v1/webhooks", {
      body: {
        name: "All agents",
        url: "https://hooks.example.com/webhook/all",
        events: ["call.started"],
      },
    })
    expect(res.body.agentIds).toBeNull()
    expect(res.body.headers).toEqual([])
  })

  it("rejects unknown events, empty events and agents of other organizations", async () => {
    const body = {
      name: "Hook",
      url: "https://hooks.example.com/webhook/abc",
      events: ["call.ended"],
    }
    const otherAgent = await createAgent((await createOrganization()).id)

    expect(
      (
        await client.post("/v1/webhooks", {
          body: { ...body, events: ["call.deleted"] },
        })
      ).status
    ).toBe(400)
    expect(
      (await client.post("/v1/webhooks", { body: { ...body, events: [] } }))
        .status
    ).toBe(400)
    expect(
      (
        await client.post("/v1/webhooks", {
          body: { ...body, headers: [{ key: "", value: "x" }] },
        })
      ).status
    ).toBe(400)

    const res = await client.post("/v1/webhooks", {
      body: { ...body, agentIds: [otherAgent.id] },
    })
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: "Agent not found" })
  })

  it.each([
    "ftp://hooks.example.com/webhook",
    "https://localhost:5678/webhook",
    "https://192.168.1.10/webhook",
    "http://internal:5678/webhook",
    "not a url",
  ])("only accepts HTTP(S) URLs with a domain name: %s", async (url) => {
    const res = await client.post("/v1/webhooks", {
      body: { name: "Hook", url, events: ["call.ended"] },
    })
    expect(res.status).toBe(400)
  })

  it("requires the webhook permissions", async () => {
    const reader = await apiFor(org, { webhook: ["read"] })
    const calls = await apiFor(org, { calls: ["read"] })
    const endpoint = await createWebhookEndpoint(org.id)

    expect((await calls.get("/v1/webhooks")).status).toBe(403)
    expect((await reader.get("/v1/webhooks")).status).toBe(200)
    expect(
      (
        await reader.post("/v1/webhooks", {
          body: {
            name: "Hook",
            url: "https://hooks.example.com/webhook",
            events: ["call.ended"],
          },
        })
      ).status
    ).toBe(403)
    expect((await reader.delete(`/v1/webhooks/${endpoint.id}`)).status).toBe(
      403
    )
  })

  it("keeps webhooks isolated per organization", async () => {
    const other = await createOrganization()
    const otherEndpoint = await createWebhookEndpoint(other.id)
    const own = await createWebhookEndpoint(org.id)

    expect(
      (await client.get("/v1/webhooks")).body.map(
        (webhook: { id: string }) => webhook.id
      )
    ).toEqual([own.id])
    expect((await client.get(`/v1/webhooks/${otherEndpoint.id}`)).status).toBe(
      404
    )
    expect(
      (await client.delete(`/v1/webhooks/${otherEndpoint.id}`)).status
    ).toBe(404)
    expect(
      await db.query.webhookEndpointsTable.findFirst({
        where: { id: otherEndpoint.id },
      })
    ).toBeDefined()
  })
})
