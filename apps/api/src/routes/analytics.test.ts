import { beforeEach, describe, expect, it } from "vitest"

import {
  defaultDashboardWidgets,
  seedOrganizationDashboard,
} from "@/lib/analytics"
import { env } from "@/lib/env"
import { createApi } from "@/tests/api"
import { createAgent } from "@/tests/factories/agents"
import {
  createOrganization,
  type TestOrganization,
  type TestUser,
} from "@/tests/factories/auth"
import { createCall, createExtractionResult } from "@/tests/factories/calls"

const serviceApi = createApi({
  headers: { Authorization: `Bearer ${env.API_TOKEN}` },
})

const range = {
  from: "2026-11-01T00:00:00.000Z",
  to: "2026-11-04T00:00:00.000Z",
  timeZone: "UTC",
}

describe("analytics", () => {
  let org: TestOrganization
  let owner: TestUser

  beforeEach(async () => {
    org = await createOrganization()
    owner = await org.as("owner")
  })

  function runQuery(body: Record<string, unknown>, user = owner) {
    return user.api.post("/api/analytics/query", {
      body: { ...range, ...body },
    })
  }

  it("creates an empty dashboard, updates and deletes it", async () => {
    const created = await owner.api.post("/api/analytics/dashboards", {
      body: { name: "Support" },
    })
    expect(created.status).toBe(201)
    expect(created.body.widgets).toEqual([])

    const [first] = defaultDashboardWidgets()
    const updated = await owner.api.patch(
      `/api/analytics/dashboards/${created.body.id}`,
      {
        body: {
          name: "Sales",
          widgets: [{ ...first, layout: { x: 2, y: 0, w: 4, h: 3 } }],
        },
      }
    )
    expect(updated.status).toBe(200)
    expect(updated.body).toMatchObject({
      name: "Sales",
      widgets: [{ id: first.id, layout: { x: 2, y: 0, w: 4, h: 3 } }],
    })

    const listed = await owner.api.get("/api/analytics/dashboards")
    expect(listed.body).toMatchObject([{ id: created.body.id, name: "Sales" }])

    const intruder = await (await createOrganization()).as("owner")
    const stolen = await intruder.api.delete(
      `/api/analytics/dashboards/${created.body.id}`
    )
    expect(stolen.status).toBe(404)

    const removed = await owner.api.delete(
      `/api/analytics/dashboards/${created.body.id}`
    )
    expect(removed.status).toBe(200)
    expect((await owner.api.get("/api/analytics/dashboards")).body).toEqual([])
  })

  it("appends new dashboards and reorders them within the organization", async () => {
    const names = ["A", "B", "C"]
    const ids: string[] = []
    for (const name of names) {
      const res = await owner.api.post("/api/analytics/dashboards", {
        body: { name },
      })
      ids.push(res.body.id)
    }
    const intruder = await (await createOrganization()).as("owner")
    const foreign = await intruder.api.post("/api/analytics/dashboards", {
      body: { name: "Foreign" },
    })
    await intruder.api.post("/api/analytics/dashboards", {
      body: { name: "Foreign 2" },
    })

    const listed = await owner.api.get("/api/analytics/dashboards")
    expect(listed.body.map((item: { name: string }) => item.name)).toEqual(
      names
    )

    const reordered = await owner.api.put("/api/analytics/dashboards/order", {
      body: { ids: [ids[2], ids[0], ids[1], foreign.body.id] },
    })
    expect(reordered.status).toBe(200)

    const after = await owner.api.get("/api/analytics/dashboards")
    expect(after.body.map((item: { name: string }) => item.name)).toEqual([
      "C",
      "A",
      "B",
    ])
    const untouched = await intruder.api.get("/api/analytics/dashboards")
    expect(untouched.body.map((item: { name: string }) => item.name)).toEqual([
      "Foreign",
      "Foreign 2",
    ])
  })

  it("seeds organizations with the default dashboard", async () => {
    await seedOrganizationDashboard(org.id)

    const listed = await owner.api.get("/api/analytics/dashboards")
    expect(listed.body).toHaveLength(1)
    expect(listed.body[0].widgets.length).toBeGreaterThan(0)
    for (const widget of listed.body[0].widgets) {
      const res = await runQuery({ query: widget.query })
      expect(res.status).toBe(200)
    }
  })

  it("lets admins manage dashboards and keeps members out", async () => {
    const admin = await org.as("admin")
    const member = await org.as("member")

    const created = await admin.api.post("/api/analytics/dashboards", {
      body: { name: "Ops" },
    })
    expect(created.status).toBe(201)
    expect((await member.api.get("/api/analytics/dashboards")).status).toBe(403)
    expect(
      (await member.api.delete(`/api/analytics/dashboards/${created.body.id}`))
        .status
    ).toBe(403)
    expect(
      (await admin.api.delete(`/api/analytics/dashboards/${created.body.id}`))
        .status
    ).toBe(200)
  })

  it("rejects an aggregation the metric does not support", async () => {
    const res = await runQuery({
      query: { metric: "calls", aggregation: "avg", filters: [] },
    })
    expect(res.status).toBe(400)
  })

  it("counts calls per day in the time zone, filling empty days", async () => {
    const agent = await createAgent(org.id)
    await createCall(org.id, agent.id, {
      startedAt: new Date("2026-11-01T10:00:00Z"),
    })
    await createCall(org.id, agent.id, {
      startedAt: new Date("2026-11-03T23:30:00Z"),
    })
    await createCall(org.id, agent.id, {
      startedAt: new Date("2026-11-05T10:00:00Z"),
    })
    const other = await createOrganization()
    await createCall(other.id, (await createAgent(other.id)).id, {
      startedAt: new Date("2026-11-01T10:00:00Z"),
    })

    const res = await runQuery({
      query: { metric: "calls", aggregation: "count", filters: [] },
      granularity: "day",
      timeZone: "Europe/Madrid",
    })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      series: [{ key: "value", label: null }],
      rows: [
        { bucket: "2026-11-01T00:00:00", values: { value: 1 } },
        { bucket: "2026-11-02T00:00:00", values: { value: 0 } },
        { bucket: "2026-11-03T00:00:00", values: { value: 0 } },
        { bucket: "2026-11-04T00:00:00", values: { value: 1 } },
      ],
    })
  })

  it("aggregates a metric broken down by agent with filters", async () => {
    const support = await createAgent(org.id, { name: "Support" })
    const sales = await createAgent(org.id, { name: "Sales" })
    const startedAt = new Date("2026-11-02T10:00:00Z")
    for (const [agentId, durationMs] of [
      [support.id, 60_000],
      [support.id, 120_000],
      [sales.id, 30_000],
    ] as const) {
      await createCall(org.id, agentId, {
        startedAt,
        status: "completed",
        direction: "inbound",
        durationMs,
      })
    }
    await createCall(org.id, sales.id, {
      startedAt,
      status: "completed",
      direction: "outbound",
      durationMs: 600_000,
    })

    const res = await runQuery({
      query: {
        metric: "duration",
        aggregation: "avg",
        breakdown: { dimension: "agent" },
        filters: [{ dimension: "direction", values: ["inbound"] }],
      },
    })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      series: [
        { key: support.id, label: "Support" },
        { key: sales.id, label: "Sales" },
      ],
      rows: [
        { bucket: null, values: { [support.id]: 90_000, [sales.id]: 30_000 } },
      ],
    })
  })

  it("charts call extraction values from the latest completed run", async () => {
    const agent = await createAgent(org.id)
    const extraction = await owner.api.post("/api/call-extractions", {
      body: {
        name: "Booked",
        description: "Did the caller book an appointment?",
        schema: { type: "boolean" },
        agentIds: [agent.id],
      },
    })

    async function complete(callId: string, value: boolean) {
      const result = await createExtractionResult(callId, {
        callExtractionId: extraction.body.id,
      })
      const res = await serviceApi.patch(
        `/api/calls/${callId}/extraction-runs/${result.runId}`,
        { body: { results: [{ id: result.id, status: "completed", value }] } }
      )
      expect(res.status).toBe(200)
    }

    async function completedCall(value: boolean) {
      const call = await createCall(org.id, agent.id, {
        startedAt: new Date("2026-11-02T10:00:00Z"),
        status: "completed",
        endedAt: new Date("2026-11-02T10:01:00Z"),
        durationMs: 60_000,
      })
      await complete(call.id, value)
      return call
    }

    const rerun = await completedCall(false)
    await completedCall(true)
    await completedCall(false)
    await complete(rerun.id, true)

    const rate = await runQuery({
      query: {
        metric: "extraction",
        aggregation: "rate",
        extractionId: extraction.body.id,
        filters: [],
      },
    })
    expect(rate.body.rows[0].values.value).toBeCloseTo((2 / 3) * 100)

    const split = await runQuery({
      query: {
        metric: "calls",
        aggregation: "count",
        breakdown: {
          dimension: "extraction",
          extractionId: extraction.body.id,
        },
        filters: [],
      },
    })
    expect(split.body).toEqual({
      series: [
        { key: "true", label: null },
        { key: "false", label: null },
      ],
      rows: [{ bucket: null, values: { true: 2, false: 1 } }],
    })
  })
})
