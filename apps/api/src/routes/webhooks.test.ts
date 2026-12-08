import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"

import { db } from "@workspace/db/client"
import { webhookEndpointsTable } from "@workspace/db/schema/webhooks"
import { decrypt } from "@/lib/encryption"
import { env } from "@/lib/env"
import { createApi } from "@/tests/api"
import { createAgent } from "@/tests/factories/agents"
import {
  createOrganization,
  type TestOrganization,
  type TestUser,
} from "@/tests/factories/auth"
import { createWebhookEndpoint } from "@/tests/factories/webhooks"

const serviceApi = createApi({
  headers: { Authorization: `Bearer ${env.API_TOKEN}` },
})

describe("webhook target (worker)", () => {
  let endpoint: Awaited<ReturnType<typeof createWebhookEndpoint>>
  let path: string

  beforeEach(async () => {
    endpoint = await createWebhookEndpoint((await createOrganization()).id, {
      headers: [{ key: "Authorization", value: "Bearer secret-token" }],
    })
    path = `/api/webhooks/${endpoint.id}/target`
  })

  it("requires the API token", async () => {
    expect((await createApi().get(path)).status).toBe(401)
  })

  it("returns the URL, the decrypted secret and the decrypted headers", async () => {
    const res = await serviceApi.get(path)

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      skip: false,
      url: endpoint.url,
      secret: endpoint.secret,
      headers: [{ key: "Authorization", value: "Bearer secret-token" }],
    })
  })

  it("skips disabled and deleted endpoints", async () => {
    await db
      .update(webhookEndpointsTable)
      .set({ enabled: false })
      .where(eq(webhookEndpointsTable.id, endpoint.id))
    expect((await serviceApi.get(path)).body).toEqual({ skip: true })

    await db
      .delete(webhookEndpointsTable)
      .where(eq(webhookEndpointsTable.id, endpoint.id))
    expect((await serviceApi.get(path)).body).toEqual({ skip: true })
  })
})

describe("webhooks (dashboard)", () => {
  let org: TestOrganization
  let admin: TestUser

  beforeEach(async () => {
    org = await createOrganization()
    admin = await org.as("admin")
  })

  it("creates, lists, updates and deletes a webhook", async () => {
    const agent = await createAgent(org.id)

    const created = await admin.api.post("/api/webhooks", {
      body: {
        name: "CRM",
        url: "https://hooks.example.com/crm",
        events: ["call.ended"],
        agentIds: [],
        headers: [{ key: "Authorization", value: "Bearer crm-token" }],
      },
    })
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      name: "CRM",
      agentIds: null,
      headers: [{ key: "Authorization", value: "Bearer crm-token" }],
      enabled: true,
      secret: expect.stringMatching(/^whsec_/),
    })
    const { id, secret } = created.body

    const stored = await db.query.webhookEndpointsTable.findFirst({
      where: { id },
    })
    expect(stored?.headers[0].value).not.toBe("Bearer crm-token")
    expect(decrypt(stored?.headers[0].value ?? "")).toBe("Bearer crm-token")

    const list = await admin.api.get("/api/webhooks")
    expect(list.body).toEqual([
      expect.objectContaining({
        id,
        name: "CRM",
        headers: [{ key: "Authorization", value: "Bearer crm-token" }],
      }),
    ])
    expect(list.body[0]).not.toHaveProperty("secret")

    const updated = await admin.api.patch(`/api/webhooks/${id}`, {
      body: {
        enabled: false,
        agentIds: [agent.id],
        events: ["call.extraction_completed"],
        headers: [{ key: "X-Api-Key", value: "crm-key" }],
      },
    })
    expect(updated.body).toMatchObject({
      enabled: false,
      agentIds: [agent.id],
      headers: [{ key: "X-Api-Key", value: "crm-key" }],
      events: ["call.extraction_completed"],
      url: "https://hooks.example.com/crm",
    })

    expect((await admin.api.get(`/api/webhooks/${id}/secret`)).body).toEqual({
      secret,
    })
    const rotated = await admin.api.post(`/api/webhooks/${id}/secret`)
    expect(rotated.body.secret).toMatch(/^whsec_/)
    expect(rotated.body.secret).not.toBe(secret)
    expect((await admin.api.get(`/api/webhooks/${id}/secret`)).body).toEqual(
      rotated.body
    )

    expect((await admin.api.delete(`/api/webhooks/${id}`)).body).toEqual({ id })
    expect((await admin.api.get("/api/webhooks")).body).toEqual([])
  })

  it("rejects URLs without a domain, invalid input and agents of other organizations", async () => {
    const body = {
      name: "Hook",
      url: "https://hooks.example.com/x",
      events: ["call.ended"],
      agentIds: [],
      headers: [],
    }
    const otherAgent = await createAgent((await createOrganization()).id)

    const privateUrl = await admin.api.post("/api/webhooks", {
      body: { ...body, url: "http://localhost:5678/webhook" },
    })
    expect(privateUrl.status).toBe(400)
    expect(
      (await admin.api.post("/api/webhooks", { body: { ...body, events: [] } }))
        .status
    ).toBe(400)
    expect(
      (
        await admin.api.post("/api/webhooks", {
          body: { ...body, headers: [{ key: "", value: "x" }] },
        })
      ).status
    ).toBe(400)
    expect(
      (
        await admin.api.post("/api/webhooks", {
          body: { ...body, agentIds: [otherAgent.id] },
        })
      ).status
    ).toBe(404)
  })

  it("keeps webhooks and secrets isolated per organization", async () => {
    const otherEndpoint = await createWebhookEndpoint(
      (await createOrganization()).id
    )

    expect((await admin.api.get("/api/webhooks")).body).toEqual([])
    expect(
      (await admin.api.get(`/api/webhooks/${otherEndpoint.id}/secret`)).status
    ).toBe(404)
    expect(
      (
        await admin.api.patch(`/api/webhooks/${otherEndpoint.id}`, {
          body: { enabled: false },
        })
      ).status
    ).toBe(404)
    expect(
      (await admin.api.delete(`/api/webhooks/${otherEndpoint.id}`)).status
    ).toBe(404)
  })
})
