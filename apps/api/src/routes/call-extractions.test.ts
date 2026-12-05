import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  CALL_EXTRACTION_MODELS,
  DEFAULT_CALL_EXTRACTION_MODEL,
} from "@workspace/shared/call-extraction/models"
import { env } from "@/lib/env"
import { callExtractionQueue } from "@/lib/queues"
import { createApi } from "@/tests/api"
import { createAgent, createAgentVersion } from "@/tests/factories/agents"
import {
  createOrganization,
  type TestOrganization,
  type TestUser,
} from "@/tests/factories/auth"
import {
  createCall,
  createExtractionResult,
  getCall,
  getExtractionResults,
} from "@/tests/factories/calls"
import { getCreditBalance, setCreditBalance } from "@/tests/factories/credits"

const serviceApi = createApi({
  headers: { Authorization: `Bearer ${env.API_TOKEN}` },
})

const transcript = [
  {
    type: "message" as const,
    id: "1",
    role: "assistant" as const,
    content: "Hello!",
    createdAt: 0,
  },
  {
    type: "message" as const,
    id: "2",
    role: "user" as const,
    content: "I need a refund",
    createdAt: 1000,
  },
]

const summary = {
  name: "Summary",
  description: "Summarize the call in one sentence",
  schema: { type: "string", choices: ["refunded"] },
}

describe("call extractions", () => {
  let org: TestOrganization
  let owner: TestUser

  beforeEach(async () => {
    org = await createOrganization()
    owner = await org.as("owner")
    vi.mocked(callExtractionQueue.add).mockClear()
  })

  async function createExtraction(
    agentIds: string[] = [],
    overrides: Record<string, unknown> = {}
  ) {
    const res = await owner.api.post("/api/call-extractions", {
      body: { ...summary, agentIds, ...overrides },
    })
    expect(res.status).toBe(201)
    return res.body
  }

  it("creates, lists, updates and deletes a call extraction", async () => {
    const agent = await createAgent(org.id, { name: "Support" })
    const created = await createExtraction([agent.id])

    expect(created).toMatchObject({
      name: "Summary",
      model: DEFAULT_CALL_EXTRACTION_MODEL,
      schema: { type: "string", choices: ["refunded"] },
    })

    const listed = await owner.api.get("/api/call-extractions")
    expect(listed.status).toBe(200)
    expect(listed.body).toMatchObject([
      { id: created.id, agents: [{ agentId: agent.id }] },
    ])

    const updated = await owner.api.patch(
      `/api/call-extractions/${created.id}`,
      {
        body: {
          ...summary,
          description: "Write five words",
          agentIds: [],
        },
      }
    )
    expect(updated.status).toBe(200)
    expect(updated.body).toMatchObject({
      description: "Write five words",
    })
    expect((await owner.api.get("/api/call-extractions")).body).toMatchObject([
      { id: created.id, agents: [] },
    ])

    const removed = await owner.api.delete(
      `/api/call-extractions/${created.id}`
    )
    expect(removed.status).toBe(200)
    expect((await owner.api.get("/api/call-extractions")).body).toEqual([])
  })

  it("starts an extraction run when a call with a transcript finishes", async () => {
    const agent = await createAgent(org.id)
    const extraction = await createExtraction([agent.id])
    const call = await createCall(org.id, agent.id)

    const res = await serviceApi.post("/api/calls/complete", {
      body: {
        callId: call.id,
        endedAt: new Date().toISOString(),
        status: "completed",
        endReason: "user_hangup",
        transcript,
      },
    })

    expect(res.status).toBe(200)
    const results = await getExtractionResults(call.id)
    expect(results).toMatchObject([
      {
        callExtractionId: extraction.id,
        name: "Summary",
        status: "pending",
        schema: { type: "string", choices: ["refunded"] },
        value: null,
      },
    ])
    expect(callExtractionQueue.add).toHaveBeenCalledWith("extract", {
      callId: call.id,
      runId: results[0].runId,
    })
  })

  it("does not start a run without a transcript or an attachment", async () => {
    const agent = await createAgent(org.id)
    await createExtraction([agent.id])
    const empty = await createCall(org.id, agent.id)

    const res = await serviceApi.post("/api/calls/complete", {
      body: {
        callId: empty.id,
        endedAt: new Date().toISOString(),
        status: "completed",
        endReason: "user_hangup",
        transcript: [],
      },
    })

    expect(res.status).toBe(200)
    expect(await getExtractionResults(empty.id)).toEqual([])

    const plain = await createAgent(org.id)
    const call = await createCall(org.id, plain.id)
    await serviceApi.post("/api/calls/complete", {
      body: {
        callId: call.id,
        endedAt: new Date().toISOString(),
        status: "completed",
        endReason: "user_hangup",
        transcript,
      },
    })
    expect(await getExtractionResults(call.id)).toEqual([])
    expect(callExtractionQueue.add).not.toHaveBeenCalled()
  })

  it("runs the extractions with the model and type from when the run started", async () => {
    const agent = await createAgent(org.id)
    await createAgentVersion(agent.id)
    const kept = await createExtraction([agent.id])
    const deleted = await createExtraction([agent.id])
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      endedAt: new Date(),
      transcript,
      durationMs: 1000,
    })

    const created = await owner.api.post(
      `/api/calls/${call.id}/extraction-runs`
    )
    expect(created.status).toBe(201)
    const runId = created.body.id
    expect(callExtractionQueue.add).toHaveBeenCalledWith("extract", {
      callId: call.id,
      runId,
    })

    await owner.api.patch(`/api/call-extractions/${kept.id}`, {
      body: {
        ...summary,
        description: "Write five words",
        model: "openai/gpt-5.4",
        schema: { type: "boolean" },
        agentIds: [agent.id],
      },
    })
    await owner.api.delete(`/api/call-extractions/${deleted.id}`)

    const results = await getExtractionResults(call.id)
    const run = await serviceApi.get(
      `/api/calls/${call.id}/extraction-runs/${runId}`
    )
    expect(run.status).toBe(200)
    expect(run.body).toEqual({
      transcript,
      extractions: [
        {
          id: results.find((result) => result.callExtractionId === kept.id)?.id,
          description: "Write five words",
          model: DEFAULT_CALL_EXTRACTION_MODEL,
          schema: kept.schema,
        },
      ],
    })
  })

  it("keeps earlier runs and lists them latest first", async () => {
    const agent = await createAgent(org.id)
    const extraction = await createExtraction([agent.id])
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      endedAt: new Date(),
      transcript,
    })
    const first = await createExtractionResult(call.id, {
      callExtractionId: extraction.id,
      status: "completed",
      value: "Old",
      createdAt: new Date(Date.now() - 60_000),
    })

    const rerun = await owner.api.post(`/api/calls/${call.id}/extraction-runs`)
    expect(rerun.status).toBe(201)

    const detail = await owner.api.get(`/api/calls/${call.id}`)
    expect(detail.body.extractionResults).toMatchObject([
      {
        runId: rerun.body.id,
        callExtractionId: extraction.id,
        status: "pending",
      },
      { id: first.id, runId: first.runId, status: "completed", value: "Old" },
    ])
  })

  it("completes the run with the outcome of each extraction", async () => {
    const agent = await createAgent(org.id)
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      endedAt: new Date(),
      transcript,
      durationMs: 60_000,
    })
    const runId = crypto.randomUUID()
    const completed = await createExtractionResult(call.id, { runId })
    const failed = await createExtractionResult(call.id, { runId })
    const missing = await createExtractionResult(call.id, { runId })

    const saved = await serviceApi.patch(
      `/api/calls/${call.id}/extraction-runs/${runId}`,
      {
        body: {
          results: [
            { id: completed.id, status: "completed", value: null },
            { id: failed.id, status: "failed", value: null },
          ],
        },
      }
    )

    expect(saved.status).toBe(200)
    const unknown = await serviceApi.patch(
      `/api/calls/${crypto.randomUUID()}/extraction-runs/${runId}`,
      { body: { results: [] } }
    )
    expect(unknown.status).toBe(404)
    expect(await getExtractionResults(call.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: completed.id,
          status: "completed",
          value: null,
          latest: true,
          cost: CALL_EXTRACTION_MODELS[
            DEFAULT_CALL_EXTRACTION_MODEL
          ].usdPerMinute.toFixed(6),
        }),
        expect.objectContaining({
          id: failed.id,
          status: "failed",
          cost: null,
          latest: false,
        }),
        expect.objectContaining({ id: missing.id, status: "failed" }),
      ])
    )
  })

  it("bills each completed extraction by call length and its model on every run", async () => {
    const agent = await createAgent(org.id)
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      endedAt: new Date(),
      transcript,
      durationMs: 120_000,
      extractionCost: "0",
      totalCost: "0.100000",
    })
    await setCreditBalance(org.id, 10)

    const bestCost = 2 * CALL_EXTRACTION_MODELS["openai/gpt-5.4"].usdPerMinute
    const cheapCost =
      2 * CALL_EXTRACTION_MODELS["openai/gpt-5.4-nano"].usdPerMinute
    const runCost = bestCost + cheapCost

    const runs = []
    for (let i = 0; i < 2; i++) {
      const runId = crypto.randomUUID()
      const best = await createExtractionResult(call.id, {
        runId,
        model: "openai/gpt-5.4",
      })
      const cheap = await createExtractionResult(call.id, {
        runId,
        model: "openai/gpt-5.4-nano",
      })
      const failed = await createExtractionResult(call.id, { runId })
      await serviceApi.patch(`/api/calls/${call.id}/extraction-runs/${runId}`, {
        body: {
          results: [
            { id: best.id, status: "completed", value: true },
            { id: cheap.id, status: "completed", value: true },
            { id: failed.id, status: "failed", value: null },
          ],
        },
      })
      runs.push({ best, cheap, failed })
    }

    const stored = new Map(
      (await getExtractionResults(call.id)).map((result) => [result.id, result])
    )
    for (const run of runs) {
      expect(stored.get(run.best.id)?.cost).toBe(bestCost.toFixed(6))
      expect(stored.get(run.cheap.id)?.cost).toBe(cheapCost.toFixed(6))
      expect(stored.get(run.failed.id)?.cost).toBeNull()
    }
    expect(stored.get(runs[0].best.id)?.latest).toBe(false)
    expect(stored.get(runs[1].best.id)?.latest).toBe(true)
    const saved = await getCall(call.id)
    expect(Number(saved.extractionCost)).toBeCloseTo(2 * runCost, 6)
    expect(Number(saved.totalCost)).toBeCloseTo(0.1 + 2 * runCost, 6)
    expect(await getCreditBalance(org.id)).toBeCloseTo(10 - 2 * runCost, 6)
  })

  it("charges a run only once when the worker retries", async () => {
    const agent = await createAgent(org.id)
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      endedAt: new Date(),
      transcript,
      durationMs: 60_000,
      extractionCost: "0",
      totalCost: "0",
    })
    const result = await createExtractionResult(call.id)
    await setCreditBalance(org.id, 10)

    for (let i = 0; i < 2; i++) {
      const res = await serviceApi.patch(
        `/api/calls/${call.id}/extraction-runs/${result.runId}`,
        {
          body: {
            results: [{ id: result.id, status: "completed", value: true }],
          },
        }
      )
      expect(res.status).toBe(200)
    }

    const price =
      CALL_EXTRACTION_MODELS[DEFAULT_CALL_EXTRACTION_MODEL].usdPerMinute
    expect(Number((await getCall(call.id)).extractionCost)).toBeCloseTo(
      price,
      6
    )
    expect(await getCreditBalance(org.id)).toBeCloseTo(10 - price, 6)
  })

  it("does not rerun extraction without credits", async () => {
    const agent = await createAgent(org.id)
    await createExtraction([agent.id])
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      endedAt: new Date(),
      transcript,
      durationMs: 1000,
    })
    await setCreditBalance(org.id, 0)

    const rerun = await owner.api.post(`/api/calls/${call.id}/extraction-runs`)
    expect(rerun.status).toBe(402)
    expect(await getExtractionResults(call.id)).toEqual([])
    expect(callExtractionQueue.add).not.toHaveBeenCalled()
  })

  it("includes extraction results in the call export", async () => {
    const agent = await createAgent(org.id)
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      transcript,
    })
    const result = await createExtractionResult(call.id, {
      status: "completed",
      value: true,
      cost: "0.003000",
    })

    const res = await serviceApi.get(`/api/calls/export/${org.id}`)
    expect(res.status).toBe(200)
    expect(res.body[0].extractionResults).toMatchObject([
      { id: result.id, runId: result.runId, value: true, cost: "0.003000" },
    ])
  })
})
