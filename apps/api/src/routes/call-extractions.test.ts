import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  CALL_EXTRACTION_MODEL_USD_PER_MINUTE,
  DEFAULT_CALL_EXTRACTION_MODEL,
} from "@workspace/shared/call-extraction/constants"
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
  createExtractionRun,
  getCall,
  getExtractionRuns,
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

  function pending(extraction: {
    id: string
    name: string
    model: string
    schema: unknown
  }) {
    return {
      id: extraction.id,
      name: extraction.name,
      model: extraction.model,
      schema: extraction.schema as { type: "boolean" },
      status: "pending" as const,
      value: null,
      cost: null,
    }
  }

  it("starts an extraction run when a call with a transcript finishes", async () => {
    const agent = await createAgent(org.id)
    const extraction = await createExtraction([agent.id])
    const call = await createCall(org.id, agent.id)

    const res = await serviceApi.post("/api/calls/complete", {
      body: {
        callId: call.id,
        endedAt: new Date().toISOString(),
        status: "completed",
        transcript,
      },
    })

    expect(res.status).toBe(200)
    const runs = await getExtractionRuns(call.id)
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({
      completedAt: null,
      results: [
        {
          id: extraction.id,
          name: "Summary",
          status: "pending",
          schema: { type: "string", choices: ["refunded"] },
          value: null,
        },
      ],
    })
    expect(callExtractionQueue.add).toHaveBeenCalledWith("extract", {
      callId: call.id,
      runId: runs[0].id,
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
        transcript: [],
      },
    })

    expect(res.status).toBe(200)
    expect(await getExtractionRuns(empty.id)).toEqual([])

    const plain = await createAgent(org.id)
    const call = await createCall(org.id, plain.id)
    await serviceApi.post("/api/calls/complete", {
      body: {
        callId: call.id,
        endedAt: new Date().toISOString(),
        status: "completed",
        transcript,
      },
    })
    expect(await getExtractionRuns(call.id)).toEqual([])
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

    const run = await serviceApi.get(
      `/api/calls/${call.id}/extraction-runs/${runId}`
    )
    expect(run.status).toBe(200)
    expect(run.body).toEqual({
      transcript,
      extractions: [
        {
          id: kept.id,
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
    const first = await createExtractionRun(call.id, {
      results: [{ ...pending(extraction), status: "completed", value: "Old" }],
      completedAt: new Date(),
      createdAt: new Date(Date.now() - 60_000),
    })

    const rerun = await owner.api.post(`/api/calls/${call.id}/extraction-runs`)
    expect(rerun.status).toBe(201)

    const detail = await owner.api.get(`/api/calls/${call.id}`)
    expect(detail.body.extractionRuns).toHaveLength(2)
    expect(detail.body.extractionRuns[0]).toMatchObject({
      completedAt: null,
      results: [{ id: extraction.id, status: "pending" }],
    })
    expect(detail.body.extractionRuns[1]).toMatchObject({
      id: first.id,
      results: [{ status: "completed", value: "Old" }],
    })
  })

  it("completes the run with the outcome of each extraction", async () => {
    const agent = await createAgent(org.id)
    const first = await createExtraction([agent.id])
    const second = await createExtraction([agent.id], {
      name: "Refund",
      description: "Did the caller ask for a refund?",
      schema: { type: "boolean" },
    })
    const deleted = await createExtraction([agent.id])
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      endedAt: new Date(),
      transcript,
      durationMs: 60_000,
    })
    const run = await createExtractionRun(call.id, {
      results: [pending(first), pending(second), pending(deleted)],
    })

    const saved = await serviceApi.patch(
      `/api/calls/${call.id}/extraction-runs/${run.id}`,
      {
        body: {
          results: [
            { id: first.id, status: "completed", value: null },
            { id: second.id, status: "failed", value: null },
          ],
        },
      }
    )

    expect(saved.status).toBe(200)
    const other = await createCall(org.id, agent.id)
    const mismatched = await serviceApi.patch(
      `/api/calls/${other.id}/extraction-runs/${run.id}`,
      { body: { results: [] } }
    )
    expect(mismatched.status).toBe(404)
    const [stored] = await getExtractionRuns(call.id)
    expect(stored.completedAt).toBeInstanceOf(Date)
    expect(stored.results).toEqual([
      {
        ...pending(first),
        status: "completed",
        cost: CALL_EXTRACTION_MODEL_USD_PER_MINUTE[
          DEFAULT_CALL_EXTRACTION_MODEL
        ].toFixed(6),
      },
      { ...pending(second), status: "failed" },
      { ...pending(deleted), status: "failed" },
    ])
  })

  it("bills each completed extraction by call length and its model on every run", async () => {
    const agent = await createAgent(org.id)
    const best = await createExtraction([agent.id], {
      model: "openai/gpt-5.4",
    })
    const cheap = await createExtraction([agent.id], {
      model: "openai/gpt-5.4-nano",
    })
    const failed = await createExtraction([agent.id])
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      endedAt: new Date(),
      transcript,
      durationMs: 120_000,
      extractionCost: "0",
      totalCost: "0.100000",
    })
    await setCreditBalance(org.id, 10)

    const bestCost = 2 * CALL_EXTRACTION_MODEL_USD_PER_MINUTE["openai/gpt-5.4"]
    const cheapCost =
      2 * CALL_EXTRACTION_MODEL_USD_PER_MINUTE["openai/gpt-5.4-nano"]
    const runCost = bestCost + cheapCost

    for (let i = 0; i < 2; i++) {
      const run = await createExtractionRun(call.id, {
        results: [pending(best), pending(cheap), pending(failed)],
      })
      await serviceApi.patch(
        `/api/calls/${call.id}/extraction-runs/${run.id}`,
        {
          body: {
            results: [
              { id: best.id, status: "completed", value: true },
              { id: cheap.id, status: "completed", value: true },
              { id: failed.id, status: "failed", value: null },
            ],
          },
        }
      )
    }

    for (const run of await getExtractionRuns(call.id)) {
      expect(run.results.map((result) => result.cost)).toEqual([
        bestCost.toFixed(6),
        cheapCost.toFixed(6),
        null,
      ])
    }
    const saved = await getCall(call.id)
    expect(Number(saved.extractionCost)).toBeCloseTo(2 * runCost, 6)
    expect(Number(saved.totalCost)).toBeCloseTo(0.1 + 2 * runCost, 6)
    expect(await getCreditBalance(org.id)).toBeCloseTo(10 - 2 * runCost, 6)
  })

  it("charges a run only once when the worker retries", async () => {
    const agent = await createAgent(org.id)
    const extraction = await createExtraction([agent.id])
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      endedAt: new Date(),
      transcript,
      durationMs: 60_000,
      extractionCost: "0",
      totalCost: "0",
    })
    const run = await createExtractionRun(call.id, {
      results: [pending(extraction)],
    })
    await setCreditBalance(org.id, 10)

    for (let i = 0; i < 2; i++) {
      const res = await serviceApi.patch(
        `/api/calls/${call.id}/extraction-runs/${run.id}`,
        {
          body: {
            results: [{ id: extraction.id, status: "completed", value: "x" }],
          },
        }
      )
      expect(res.status).toBe(200)
    }

    const price =
      CALL_EXTRACTION_MODEL_USD_PER_MINUTE[DEFAULT_CALL_EXTRACTION_MODEL]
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
    expect(await getExtractionRuns(call.id)).toEqual([])
    expect(callExtractionQueue.add).not.toHaveBeenCalled()
  })

  it("includes extraction runs in the call export", async () => {
    const agent = await createAgent(org.id)
    const call = await createCall(org.id, agent.id, {
      status: "completed",
      transcript,
    })
    const results = [
      {
        id: crypto.randomUUID(),
        name: "Summary",
        status: "completed" as const,
        model: DEFAULT_CALL_EXTRACTION_MODEL,
        schema: { type: "string" as const, choices: ["refunded"] },
        value: "A short call",
        cost: "0.003000",
      },
    ]
    await createExtractionRun(call.id, { results })

    const res = await serviceApi.get(`/api/calls/export/${org.id}`)
    expect(res.status).toBe(200)
    expect(res.body[0].extractionRuns).toMatchObject([{ results }])
  })
})
