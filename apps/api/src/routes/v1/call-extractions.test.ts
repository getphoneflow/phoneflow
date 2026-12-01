import { beforeEach, describe, expect, it } from "vitest"

import { type Api, createApi } from "@/tests/api"
import { createAgent } from "@/tests/factories/agents"
import { createApiKey } from "@/tests/factories/api-keys"
import {
  createOrganization,
  type TestOrganization,
} from "@/tests/factories/auth"

describe("public API call extractions", () => {
  let org: TestOrganization
  let client: Api

  beforeEach(async () => {
    org = await createOrganization()
    const key = await createApiKey(await org.as("owner"), {
      callExtraction: ["create", "read", "update", "delete"],
    })
    client = createApi({ headers: { "x-api-key": key } })
  })

  it("creates, replaces and deletes a call extraction", async () => {
    const agent = await createAgent(org.id)

    const created = await client.post("/v1/call-extractions", {
      body: {
        name: "Interested",
        description: "Whether the caller wants a demo",
        schema: { type: "boolean" },
        agentIds: [agent.id],
      },
    })
    expect(created.status).toBe(201)
    expect(created.body).toEqual({
      id: expect.any(String),
      name: "Interested",
      description: "Whether the caller wants a demo",
      model: "openai/gpt-5.4-mini",
      schema: { type: "boolean" },
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
      agents: [{ agentId: agent.id }],
    })
    const id = created.body.id

    const updated = await client.put(`/v1/call-extractions/${id}`, {
      body: {
        name: "Plan",
        description: "Plan the caller picked",
        schema: { type: "string", choices: ["basic", "pro"] },
        agentIds: [],
      },
    })
    expect(updated.status).toBe(200)
    expect(updated.body).toEqual(
      expect.objectContaining({
        name: "Plan",
        schema: { type: "string", choices: ["basic", "pro"] },
        agents: [],
      })
    )

    expect((await client.get("/v1/call-extractions")).body).toEqual([
      updated.body,
    ])
    expect(await client.delete(`/v1/call-extractions/${id}`)).toEqual({
      status: 200,
      body: { id },
    })
    expect((await client.get(`/v1/call-extractions/${id}`)).status).toBe(404)
  })

  it("rejects invalid schemas in English", async () => {
    const res = await client.post("/v1/call-extractions", {
      headers: { "Accept-Language": "es" },
      body: {
        name: "Budget",
        description: "Budget of the caller",
        schema: { type: "number", minimum: 10, maximum: 1 },
        agentIds: [],
      },
    })
    expect(res.status).toBe(400)
    expect(res.body.error).toEqual([
      expect.objectContaining({
        message: "maximum must be greater than or equal to minimum",
        path: ["schema", "maximum"],
      }),
    ])
  })

  it("does not attach agents of another organization", async () => {
    const otherAgent = await createAgent((await createOrganization()).id)

    const res = await client.post("/v1/call-extractions", {
      body: {
        name: "Interested",
        description: "Whether the caller wants a demo",
        schema: { type: "boolean" },
        agentIds: [otherAgent.id],
      },
    })
    expect(res).toEqual({ status: 404, body: { error: "Agent not found" } })
    expect((await client.get("/v1/call-extractions")).body).toEqual([])
  })
})
