import { beforeEach, describe, expect, it, vi } from "vitest"

import api from "@/api"
import {
  getRecording,
  placeOutboundCall,
  removeCallParticipants,
} from "@/lib/livekit"
import { type Api, createApi } from "@/tests/api"
import { createAgent, createAgentVersion } from "@/tests/factories/agents"
import { createApiKey } from "@/tests/factories/api-keys"
import {
  createOrganization,
  type TestOrganization,
} from "@/tests/factories/auth"
import { createCall, createExtractionResult } from "@/tests/factories/calls"
import { setCreditBalance } from "@/tests/factories/credits"
import { createPhoneNumber } from "@/tests/factories/phone-numbers"

describe("public API calls", () => {
  let org: TestOrganization
  let key: string
  let client: Api

  beforeEach(async () => {
    org = await createOrganization()
    key = await createApiKey(await org.as("owner"), {
      calls: ["create", "read"],
    })
    client = createApi({ headers: { "x-api-key": key } })
  })

  it("lists calls without internal fields", async () => {
    const agent = await createAgent(org.id, { name: "Support" })
    const version = await createAgentVersion(agent.id, { number: 2 })
    const call = await createCall(org.id, agent.id, {
      agentVersionId: version.id,
      status: "completed",
      startedAt: new Date("2026-01-01T10:00:00.000Z"),
      endedAt: new Date("2026-01-01T10:01:00.000Z"),
      durationMs: 60_000,
      totalCost: "0.123456",
      recordingStartedAt: new Date(),
      variables: { name: "Ada" },
      metadata: { lead_id: "crm_1" },
    })
    await createCall(org.id, (await createAgent(org.id)).id)

    const res = await client.get(`/v1/calls?agentId=${agent.id}&pageSize=5`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      items: [
        {
          id: call.id,
          agentId: agent.id,
          agentVersionId: version.id,
          batchCallId: null,
          contactId: null,
          channel: "web_call",
          direction: "inbound",
          status: "completed",
          endReason: null,
          fromNumber: null,
          toNumber: null,
          startedAt: "2026-01-01T10:00:00.000Z",
          endedAt: "2026-01-01T10:01:00.000Z",
          durationMs: 60_000,
          sttModel: call.sttModel,
          llmModel: call.llmModel,
          ttsModel: call.ttsModel,
          sttCost: null,
          llmCost: null,
          ttsCost: null,
          telephonyCost: null,
          platformCost: null,
          extractionCost: null,
          totalCost: "0.123456",
          variables: { name: "Ada" },
          metadata: { lead_id: "crm_1" },
          createdAt: call.createdAt.toISOString(),
          updatedAt: call.updatedAt.toISOString(),
        },
      ],
      total: 1,
      page: 1,
      pageSize: 5,
    })

    const invalid = await client.get("/v1/calls?pageSize=500")
    expect(invalid.status).toBe(400)
    expect(invalid.body.error).toEqual([
      expect.objectContaining({ path: ["pageSize"] }),
    ])
  })

  it("returns a call with its transcript and extraction", async () => {
    const agent = await createAgent(org.id)
    const transcript = [
      {
        type: "message" as const,
        id: "m1",
        role: "user" as const,
        content: "Hi",
        createdAt: 0,
      },
    ]
    const call = await createCall(org.id, agent.id, {
      transcript,
      metadata: { lead_id: "crm_2" },
    })

    const res = await client.get(`/v1/calls/${call.id}`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual(
      expect.objectContaining({
        id: call.id,
        transcript,
        metadata: { lead_id: "crm_2" },
        extractionResults: [],
      })
    )
    expect(res.body).not.toHaveProperty("agent")
  })

  it("returns every extraction result of the call, latest run first", async () => {
    const agent = await createAgent(org.id)
    const call = await createCall(org.id, agent.id)
    const first = await createExtractionResult(call.id, {
      status: "completed",
      value: false,
      createdAt: new Date(Date.now() - 60_000),
    })
    const second = await createExtractionResult(call.id, {
      status: "completed",
      value: true,
    })

    const res = await client.get(`/v1/calls/${call.id}`)
    expect(res.body.extractionResults).toMatchObject([
      { id: second.id, runId: second.runId, value: true },
      { id: first.id, runId: first.runId, value: false },
    ])
  })

  it("places an outbound call and returns its id", async () => {
    const agent = await createAgent(org.id)
    const phoneNumber = await createPhoneNumber(org.id)
    const callId = crypto.randomUUID()
    vi.mocked(placeOutboundCall).mockResolvedValueOnce({ callId })

    const res = await client.post("/v1/calls", {
      body: {
        phoneNumberId: phoneNumber.id,
        agentId: agent.id,
        toNumber: "+15550000301",
        variables: { name: "Grace" },
        metadata: { lead_id: "crm_48213" },
      },
    })

    expect(res).toEqual({ status: 202, body: { id: callId } })
    expect(placeOutboundCall).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: agent.id,
        agentVersionId: null,
        toNumber: "+15550000301",
        fromNumber: phoneNumber.number,
        variables: { name: "Grace" },
        metadata: { lead_id: "crm_48213" },
        batchCallId: null,
      })
    )
  })

  it("validates call metadata limits", async () => {
    const agent = await createAgent(org.id)
    const phoneNumber = await createPhoneNumber(org.id)
    const base = {
      phoneNumberId: phoneNumber.id,
      agentId: agent.id,
      toNumber: "+15550000301",
    }

    const tooManyKeys = Object.fromEntries(
      Array.from({ length: 51 }, (_, i) => [`key_${i}`, "value"])
    )
    const keyTooLong = { ["a".repeat(41)]: "value" }
    const valueTooLong = { key: "a".repeat(501) }

    for (const metadata of [tooManyKeys, keyTooLong, valueTooLong]) {
      const res = await client.post("/v1/calls", {
        body: { ...base, metadata },
      })
      expect(res.status).toBe(400)
    }
    expect(placeOutboundCall).not.toHaveBeenCalled()

    const maxValid = Object.fromEntries(
      Array.from({ length: 50 }, (_, i) => [
        `k${String(i).padStart(39, "0")}`,
        "v".repeat(500),
      ])
    )
    const ok = await client.post("/v1/calls", {
      body: { ...base, metadata: maxValid },
    })
    expect(ok.status).toBe(202)
    expect(placeOutboundCall).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: maxValid })
    )
  })

  it("explains in English why a call cannot be placed", async () => {
    const agent = await createAgent(org.id)
    const noSip = await createPhoneNumber(org.id, { sipAddress: null })
    const withSip = await createPhoneNumber(org.id)
    const headers = { "Accept-Language": "es" }

    const missingSip = await client.post("/v1/calls", {
      headers,
      body: { phoneNumberId: noSip.id, agentId: agent.id, toNumber: "+1555" },
    })
    expect(missingSip.status).toBe(400)
    expect(missingSip.body.error).toEqual([
      expect.objectContaining({ path: ["toNumber"] }),
    ])

    const withoutSip = await client.post("/v1/calls", {
      headers,
      body: {
        phoneNumberId: noSip.id,
        agentId: agent.id,
        toNumber: "+15550000301",
      },
    })
    expect(withoutSip).toEqual({
      status: 422,
      body: { error: "Phone number has no SIP connection" },
    })

    await setCreditBalance(org.id, 0)
    const noCredits = await client.post("/v1/calls", {
      headers,
      body: {
        phoneNumberId: withSip.id,
        agentId: agent.id,
        toNumber: "+15550000301",
      },
    })
    expect(noCredits).toEqual({
      status: 402,
      body: { error: "Insufficient credits" },
    })
    expect(placeOutboundCall).not.toHaveBeenCalled()
  })

  it("ends only in-progress calls", async () => {
    const agent = await createAgent(org.id)
    const live = await createCall(org.id, agent.id, {
      livekitRoomName: "room-live",
    })
    const done = await createCall(org.id, agent.id, { status: "completed" })

    expect(await client.post(`/v1/calls/${live.id}/end`)).toEqual({
      status: 200,
      body: { ok: true },
    })
    expect(removeCallParticipants).toHaveBeenCalledWith("room-live")
    expect(await client.post(`/v1/calls/${done.id}/end`)).toEqual({
      status: 409,
      body: { error: "Call is not in progress" },
    })
  })

  it("streams the recording", async () => {
    const call = await createCall(org.id, (await createAgent(org.id)).id)
    vi.mocked(getRecording).mockResolvedValueOnce({
      Body: {
        transformToWebStream: () => new Blob(["audio"]).stream(),
      } as never,
      ContentLength: 5,
    })

    const res = await api.request(`/v1/calls/${call.id}/recording`, {
      headers: { "x-api-key": key },
    })
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("audio/mp4")
    expect(await res.text()).toBe("audio")
  })

  it("only reaches the key's organization", async () => {
    const other = await createOrganization()
    const otherAgent = await createAgent(other.id)
    const otherCall = await createCall(other.id, otherAgent.id)
    const phoneNumber = await createPhoneNumber(org.id)

    expect((await client.get("/v1/calls")).body.total).toBe(0)
    expect((await client.get(`/v1/calls/${otherCall.id}`)).status).toBe(404)
    expect((await client.post(`/v1/calls/${otherCall.id}/end`)).status).toBe(
      404
    )
    expect(
      (await client.get(`/v1/calls/${otherCall.id}/recording`)).status
    ).toBe(404)
    const res = await client.post("/v1/calls", {
      body: {
        phoneNumberId: phoneNumber.id,
        agentId: otherAgent.id,
        toNumber: "+15550000301",
      },
    })
    expect(res).toEqual({ status: 404, body: { error: "Agent not found" } })
  })
})
