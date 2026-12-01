import { beforeEach, describe, expect, it } from "vitest"

import { batchCallsQueue } from "@/lib/queues"
import { type Api, createApi } from "@/tests/api"
import { createAgent } from "@/tests/factories/agents"
import { createApiKey } from "@/tests/factories/api-keys"
import {
  createOrganization,
  type TestOrganization,
} from "@/tests/factories/auth"
import { setCreditBalance } from "@/tests/factories/credits"
import { createPhoneNumber } from "@/tests/factories/phone-numbers"

describe("public API batch calls", () => {
  let org: TestOrganization
  let client: Api

  beforeEach(async () => {
    org = await createOrganization()
    client = createApi({
      headers: {
        "x-api-key": await createApiKey(await org.as("owner"), {
          calls: ["create", "read"],
        }),
      },
    })
  })

  it("schedules a batch call and reads it back", async () => {
    const agent = await createAgent(org.id)
    const phoneNumber = await createPhoneNumber(org.id)
    const scheduledAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()

    const created = await client.post("/v1/batch-calls", {
      body: {
        name: "Reminders",
        phoneNumberId: phoneNumber.id,
        agentId: agent.id,
        scheduledAt,
        recipients: [
          { toNumber: "+14155550101", variables: { first_name: "Ada" } },
          { toNumber: "+14155550102" },
        ],
      },
    })
    expect(created.status).toBe(201)
    expect(created.body).toEqual({
      id: expect.any(String),
      name: "Reminders",
      phoneNumberId: phoneNumber.id,
      agentId: agent.id,
      agentVersionId: null,
      status: "scheduled",
      scheduledAt,
      totalCount: 2,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    })
    expect(batchCallsQueue.add).toHaveBeenCalledWith(
      "process-batch-call",
      { batchCallId: created.body.id },
      { delay: expect.any(Number) }
    )

    expect((await client.get("/v1/batch-calls")).body).toEqual([created.body])
    expect(
      (await client.get(`/v1/batch-calls/${created.body.id}`)).body
    ).toEqual(created.body)
  })

  it("explains why a batch call cannot be created", async () => {
    const agent = await createAgent(org.id)
    const phoneNumber = await createPhoneNumber(org.id)
    const body = {
      name: "Reminders",
      phoneNumberId: phoneNumber.id,
      agentId: agent.id,
      recipients: [{ toNumber: "+14155550101" }],
    }

    expect(
      await client.post("/v1/batch-calls", {
        body: { ...body, scheduledAt: "2020-01-01T00:00:00.000Z" },
      })
    ).toEqual({
      status: 422,
      body: { error: "Scheduled time must be in the future" },
    })

    const otherAgent = await createAgent((await createOrganization()).id)
    expect(
      await client.post("/v1/batch-calls", {
        body: { ...body, agentId: otherAgent.id },
      })
    ).toEqual({ status: 404, body: { error: "Agent not found" } })

    await setCreditBalance(org.id, 0)
    expect(await client.post("/v1/batch-calls", { body })).toEqual({
      status: 402,
      body: { error: "Insufficient credits" },
    })
    expect(batchCallsQueue.add).not.toHaveBeenCalled()
    expect(
      (await client.get(`/v1/batch-calls/${crypto.randomUUID()}`)).body
    ).toEqual({ error: "Batch call not found" })
  })
})
