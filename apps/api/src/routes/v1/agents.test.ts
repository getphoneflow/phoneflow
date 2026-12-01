import { beforeEach, describe, expect, it } from "vitest"

import { type Api, createApi } from "@/tests/api"
import {
  agentConfig,
  createAgent,
  createAgentVersion,
} from "@/tests/factories/agents"
import { createApiKey } from "@/tests/factories/api-keys"
import {
  createOrganization,
  type TestOrganization,
  type TestUser,
} from "@/tests/factories/auth"

describe("public API agents", () => {
  let org: TestOrganization
  let owner: TestUser
  let client: Api

  beforeEach(async () => {
    org = await createOrganization()
    owner = await org.as("owner")
    client = createApi({
      headers: {
        "x-api-key": await createApiKey(owner, {
          agent: ["create", "read", "update", "delete"],
        }),
      },
    })
  })

  it("creates, updates, publishes and deletes an agent", async () => {
    const config = agentConfig()
    const created = await client.post("/v1/agents", {
      body: { name: "Support", config },
    })
    expect(created.status).toBe(201)
    expect(created.body).toEqual({
      id: expect.any(String),
      name: "Support",
      config,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    })
    const id = created.body.id

    const renamed = await client.patch(`/v1/agents/${id}`, {
      body: { name: "Sales" },
    })
    expect(renamed.status).toBe(200)
    expect(renamed.body).toEqual(
      expect.objectContaining({ name: "Sales", config })
    )

    const newConfig = agentConfig({ globalPrompt: "Be brief" })
    const configured = await client.patch(`/v1/agents/${id}`, {
      body: { config: newConfig },
    })
    expect(configured.body).toEqual(
      expect.objectContaining({ name: "Sales", config: newConfig })
    )
    expect((await client.get(`/v1/agents/${id}`)).body).toEqual(configured.body)

    const published = await client.post(`/v1/agents/${id}/publish`, {
      body: { name: "First" },
    })
    expect(published.status).toBe(201)
    expect(published.body).toEqual({
      id: expect.any(String),
      agentId: id,
      number: 1,
      name: "First",
      description: null,
      config: newConfig,
      publishedAt: expect.any(String),
      createdAt: expect.any(String),
    })

    const { config: _, ...summary } = published.body
    expect((await client.get(`/v1/agents/${id}/versions`)).body).toEqual([
      summary,
    ])
    expect((await client.get(`/v1/agents/${id}/versions/1`)).body).toEqual(
      published.body
    )

    const deleted = await client.delete(`/v1/agents/${id}`)
    expect(deleted).toEqual({ status: 200, body: { id } })
    expect((await client.get(`/v1/agents/${id}`)).status).toBe(404)
  })

  it("answers validation and not found errors in English", async () => {
    const headers = { "Accept-Language": "es" }

    const invalid = await client.post("/v1/agents", {
      headers,
      body: { name: " ", config: { ...agentConfig(), nodes: [] } },
    })
    expect(invalid.status).toBe(400)
    expect(invalid.body.success).toBe(false)
    expect(invalid.body.error).toEqual([
      expect.objectContaining({ path: ["name"] }),
      { message: "Invalid agent config", path: ["config"] },
    ])

    const agent = await createAgent(org.id)
    const invalidConfig = await client.patch(`/v1/agents/${agent.id}`, {
      body: { config: { ...agentConfig(), stt: { model: "unknown" } } },
    })
    expect(invalidConfig.body.error).toEqual([
      { message: "Invalid agent config", path: ["config"] },
    ])

    const empty = await client.patch(`/v1/agents/${agent.id}`, { body: {} })
    expect(empty.body.error).toEqual([
      expect.objectContaining({ message: "Provide name or config" }),
    ])

    const missing = await client.get(`/v1/agents/${crypto.randomUUID()}`, {
      headers,
    })
    expect(missing).toEqual({ status: 404, body: { error: "Agent not found" } })

    const version = await client.get(`/v1/agents/${agent.id}/versions/3`)
    expect(version).toEqual({
      status: 404,
      body: { error: "Agent version not found" },
    })
  })

  it("only reaches the key's organization", async () => {
    const other = await createOrganization()
    const otherAgent = await createAgent(other.id)
    await createAgentVersion(otherAgent.id)

    expect((await client.get("/v1/agents")).body).toEqual([])
    for (const res of [
      await client.get(`/v1/agents/${otherAgent.id}`),
      await client.get(`/v1/agents/${otherAgent.id}/versions`),
      await client.get(`/v1/agents/${otherAgent.id}/versions/1`),
      await client.patch(`/v1/agents/${otherAgent.id}`, {
        body: { name: "Taken" },
      }),
      await client.post(`/v1/agents/${otherAgent.id}/publish`),
      await client.delete(`/v1/agents/${otherAgent.id}`),
    ]) {
      expect(res.status).toBe(404)
    }
  })

  it("requires an API key with the route's permission", async () => {
    const agent = await createAgent(org.id)
    const readOnly = createApi({
      headers: { "x-api-key": await createApiKey(owner, { agent: ["read"] }) },
    })

    expect((await readOnly.get(`/v1/agents/${agent.id}`)).status).toBe(200)
    expect(await readOnly.delete(`/v1/agents/${agent.id}`)).toEqual({
      status: 403,
      body: { error: "API key lacks the required permissions" },
    })
    expect(await createApi().get("/v1/agents")).toEqual({
      status: 401,
      body: { error: "Missing API key" },
    })
    expect(
      await createApi({ headers: { "x-api-key": "pf_wrong" } }).get(
        "/v1/agents"
      )
    ).toEqual({ status: 401, body: { error: "Invalid API key" } })
  })
})
