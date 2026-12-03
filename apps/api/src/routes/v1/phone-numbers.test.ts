import { beforeEach, describe, expect, it } from "vitest"

import { env } from "@/lib/env"
import { deprovisionInbound, provisionInbound } from "@/lib/livekit"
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
} from "@/tests/factories/auth"
import {
  createPhoneNumber,
  randomPhoneNumber,
} from "@/tests/factories/phone-numbers"

const serviceApi = createApi({
  headers: { Authorization: `Bearer ${env.API_TOKEN}` },
})

describe("public API phone numbers", () => {
  let org: TestOrganization
  let client: Api

  beforeEach(async () => {
    org = await createOrganization()
    client = createApi({
      headers: {
        "x-api-key": await createApiKey(await org.as("owner"), {
          phoneNumber: ["create", "read", "update", "delete"],
        }),
      },
    })
  })

  it("adds, reads and deletes a number without exposing the SIP password", async () => {
    const number = randomPhoneNumber()
    const created = await client.post("/v1/phone-numbers", {
      body: {
        number,
        sipAddress: "sip.example.com",
        sipUsername: "trunk",
        sipPassword: "secret",
      },
    })
    expect(created.status).toBe(201)
    expect(created.body).toEqual({
      id: expect.any(String),
      number,
      sipAddress: "sip.example.com",
      sipUsername: "trunk",
      agentId: null,
      agentVersionId: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    })
    expect(provisionInbound).toHaveBeenCalledWith({ number })

    const id = created.body.id
    expect((await client.get("/v1/phone-numbers")).body).toEqual([created.body])
    expect((await client.get(`/v1/phone-numbers/${id}`)).body).toEqual(
      created.body
    )

    expect(await client.delete(`/v1/phone-numbers/${id}`)).toEqual({
      status: 200,
      body: { id },
    })
    expect(deprovisionInbound).toHaveBeenCalledWith({ number })
    expect((await client.get(`/v1/phone-numbers/${id}`)).status).toBe(404)
  })

  it("connects an agent that answers the next inbound call", async () => {
    const phoneNumber = await createPhoneNumber(org.id, { agentId: null })
    const agent = await createAgent(org.id, {
      config: agentConfig({ globalPrompt: "Draft" }),
    })
    const version = await createAgentVersion(agent.id, {
      config: agentConfig({ globalPrompt: "Published" }),
    })
    const startInbound = () =>
      serviceApi.post("/api/calls/start/inbound", {
        body: {
          fromNumber: "+15551230000",
          toNumber: phoneNumber.number,
          livekitRoomName: `room-${crypto.randomUUID()}`,
          startedAt: new Date().toISOString(),
        },
      })

    expect((await startInbound()).status).toBe(404)

    const connected = await client.patch(
      `/v1/phone-numbers/${phoneNumber.id}`,
      { body: { agentId: agent.id, agentVersionId: version.id } }
    )
    expect(connected.body).toEqual(
      expect.objectContaining({
        agentId: agent.id,
        agentVersionId: version.id,
      })
    )
    expect((await startInbound()).body.config.globalPrompt).toBe("Published")

    const draft = await client.patch(`/v1/phone-numbers/${phoneNumber.id}`, {
      body: { agentId: agent.id },
    })
    expect(draft.body.agentVersionId).toBeNull()
    expect((await startInbound()).body.config.globalPrompt).toBe("Draft")
    expect(provisionInbound).not.toHaveBeenCalled()

    await client.patch(`/v1/phone-numbers/${phoneNumber.id}`, {
      body: { agentId: null },
    })
    expect((await startInbound()).status).toBe(404)
  })

  it("sets up the SIP trunk again when the number changes", async () => {
    const phoneNumber = await createPhoneNumber(org.id)
    const newNumber = randomPhoneNumber()

    const res = await client.patch(`/v1/phone-numbers/${phoneNumber.id}`, {
      body: {
        number: newNumber,
        sipUsername: "new-user",
        sipPassword: "new-secret",
      },
    })
    expect(res.status).toBe(200)
    expect(res.body).not.toHaveProperty("sipPassword")
    expect(deprovisionInbound).toHaveBeenCalledWith({
      number: phoneNumber.number,
    })
    expect(provisionInbound).toHaveBeenCalledWith({ number: newNumber })
  })

  it("rejects taken numbers and agents of other organizations", async () => {
    const other = await createOrganization()
    const taken = await createPhoneNumber(other.id)
    const otherAgent = await createAgent(other.id)
    const agent = await createAgent(org.id)
    const otherVersion = await createAgentVersion(otherAgent.id)

    expect(
      await client.post("/v1/phone-numbers", {
        body: { number: taken.number, sipUsername: "u", sipPassword: "p" },
      })
    ).toEqual({ status: 409, body: { error: "Phone number already exists" } })
    expect(
      await client.post("/v1/phone-numbers", {
        body: {
          number: randomPhoneNumber(),
          sipUsername: "u",
          sipPassword: "p",
          agentId: otherAgent.id,
        },
      })
    ).toEqual({ status: 404, body: { error: "Agent not found" } })
    expect(
      await client.post("/v1/phone-numbers", {
        body: {
          number: randomPhoneNumber(),
          sipUsername: "u",
          sipPassword: "p",
          agentId: agent.id,
          agentVersionId: otherVersion.id,
        },
      })
    ).toEqual({ status: 404, body: { error: "Agent version not found" } })

    const versionOnly = await client.post("/v1/phone-numbers", {
      body: {
        number: randomPhoneNumber(),
        sipUsername: "u",
        sipPassword: "p",
        agentVersionId: otherVersion.id,
      },
    })
    expect(versionOnly.body.error).toEqual([
      expect.objectContaining({
        message: "agentId is required with agentVersionId",
        path: ["agentId"],
      }),
    ])

    expect((await client.get(`/v1/phone-numbers/${taken.id}`)).status).toBe(404)
    expect(
      (await client.patch(`/v1/phone-numbers/${taken.id}`, { body: {} })).status
    ).toBe(404)
    expect((await client.delete(`/v1/phone-numbers/${taken.id}`)).status).toBe(
      404
    )
  })
})
