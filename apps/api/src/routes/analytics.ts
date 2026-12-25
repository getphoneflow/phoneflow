import {
  type AnyColumn,
  and,
  eq,
  gte,
  inArray,
  lt,
  type SQL,
  sql,
} from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { Hono } from "hono"

import { db } from "@workspace/db/client"
import { agentsTable } from "@workspace/db/schema/agents"
import { analyticsDashboardsTable } from "@workspace/db/schema/analytics"
import { callExtractionResultsTable } from "@workspace/db/schema/call-extractions"
import { callsTable } from "@workspace/db/schema/calls"
import {
  analyticsDashboardParamsSchema,
  createAnalyticsDashboardRequestSchema,
  reorderAnalyticsDashboardsRequestSchema,
  runAnalyticsQueryRequestSchema,
  updateAnalyticsDashboardRequestSchema,
} from "@workspace/shared/api/analytics/schemas"
import type {
  AnalyticsDashboardListResponse,
  AnalyticsDashboardResponse,
  AnalyticsDimension,
  AnalyticsGranularity,
  AnalyticsQuery,
  AnalyticsQueryResponse,
  DeleteAnalyticsDashboardResponse,
  ReorderAnalyticsDashboardsResponse,
} from "@workspace/shared/api/analytics/types"
import { requireOrganization } from "@/lib/auth/organization"
import { requirePermission } from "@/lib/auth/permissions"
import { t } from "@/lib/i18n"
import { logger } from "@/lib/logger"
import { validatorI18n } from "@/lib/validator"

export const analyticsRoutes = new Hono()

const MAX_BUCKETS = 1000
const MAX_BREAKDOWN_SERIES = 10

const GRANULARITY_MS: Record<AnalyticsGranularity, number> = {
  hour: 3_600_000,
  day: 86_400_000,
  week: 604_800_000,
  month: 2_592_000_000,
}

const dashboardColumns = {
  id: analyticsDashboardsTable.id,
  name: analyticsDashboardsTable.name,
  widgets: analyticsDashboardsTable.widgets,
  createdAt: analyticsDashboardsTable.createdAt,
  updatedAt: analyticsDashboardsTable.updatedAt,
}

const metricResults = alias(callExtractionResultsTable, "metric_results")
const breakdownResults = alias(callExtractionResultsTable, "breakdown_results")

type ResultColumns = Record<
  "value" | "callId" | "callExtractionId" | "latest",
  AnyColumn
>

function valueText(results: ResultColumns) {
  return sql<string>`${results.value} #>> '{}'`
}

function joinResults(
  results: ResultColumns,
  callExtractionId: string | undefined
) {
  if (!callExtractionId) return sql`false`
  return and(
    eq(results.callId, callsTable.id),
    eq(results.callExtractionId, callExtractionId),
    eq(results.latest, true)
  )
}

function dimensionExpression(dimension: AnalyticsDimension): SQL<string> {
  switch (dimension) {
    case "agent":
      return sql`${callsTable.agentId}::text`
    case "direction":
      return sql`${callsTable.direction}`
    case "channel":
      return sql`${callsTable.channel}`
    case "status":
      return sql`${callsTable.status}`
    case "end_reason":
      return sql`${callsTable.endReason}`
    case "extraction":
      return valueText(breakdownResults)
  }
}

function metricExpression(query: AnalyticsQuery): SQL {
  const completed = sql`${callsTable.status} = 'completed'`
  const valueType = sql`json_typeof(${metricResults.value})`

  switch (query.metric) {
    case "calls":
      return sql`1`
    case "duration":
      return sql`case when ${completed} then ${callsTable.durationMs} end`
    case "cost":
      return sql`${callsTable.totalCost}`
    case "answer_rate":
      return sql`case ${callsTable.status} when 'completed' then 100 when 'no_answer' then 0 end`
    case "transfer_rate":
      return sql`case when ${completed} then (case when ${callsTable.endReason} = 'transferred' then 100 else 0 end) end`
    case "extraction":
      if (query.aggregation === "count") return sql`${metricResults.id}`
      if (query.aggregation === "rate") {
        return sql`case when ${valueType} = 'boolean' then (case when ${valueText(metricResults)} = 'true' then 100 else 0 end) end`
      }
      return sql`case when ${valueType} = 'number' then (${valueText(metricResults)})::double precision end`
  }
}

function aggregate(query: AnalyticsQuery): SQL<number | null> {
  const value = metricExpression(query)
  const aggregated = {
    count: sql`count(${value})`,
    sum: sql`sum(${value})`,
    avg: sql`avg(${value})`,
    rate: sql`avg(${value})`,
    min: sql`min(${value})`,
    max: sql`max(${value})`,
    p50: sql`percentile_cont(0.5) within group (order by ${value})`,
    p90: sql`percentile_cont(0.9) within group (order by ${value})`,
  }[query.aggregation]

  return sql<number | null>`(${aggregated})::double precision`
}

function filterCondition(filter: AnalyticsQuery["filters"][number]): SQL {
  if (filter.dimension !== "extraction") {
    return inArray(dimensionExpression(filter.dimension), filter.values)
  }

  const results = alias(callExtractionResultsTable, "filter_results")
  return sql`exists (select 1 from ${results} where ${joinResults(results, filter.extractionId)} and ${inArray(valueText(results), filter.values)})`
}

analyticsRoutes.post(
  "/query",
  requireOrganization,
  requirePermission({ analytics: ["read"] }),
  validatorI18n("json", runAnalyticsQueryRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const locale = c.get("locale")
    const { query, from, to, timeZone, granularity } = c.req.valid("json")
    const { breakdown } = query

    if (
      granularity &&
      (new Date(to).getTime() - new Date(from).getTime()) /
        GRANULARITY_MS[granularity] >
        MAX_BUCKETS
    ) {
      return c.json({ error: t(locale, "analytics.too_many_buckets") }, 400)
    }

    try {
      const localTime = sql`${callsTable.startedAt} at time zone ${timeZone}`
      const bucket = granularity
        ? sql<string>`to_char(date_trunc(${granularity}, ${localTime}), 'YYYY-MM-DD"T"HH24:MI:SS')`
        : sql<null>`null`
      const group = breakdown
        ? dimensionExpression(breakdown.dimension)
        : sql<string>`'value'`

      let statement = db
        .select({
          bucket,
          group,
          value: aggregate(query),
          calls: sql<number>`count(*)::int`,
        })
        .from(callsTable)
        .$dynamic()

      if (query.metric === "extraction") {
        statement = statement.leftJoin(
          metricResults,
          joinResults(metricResults, query.extractionId)
        )
      }
      if (breakdown?.dimension === "extraction") {
        statement = statement.leftJoin(
          breakdownResults,
          joinResults(breakdownResults, breakdown.extractionId)
        )
      }

      const results = await statement
        .where(
          and(
            eq(callsTable.organizationId, organizationId),
            gte(callsTable.startedAt, new Date(from)),
            lt(callsTable.startedAt, new Date(to)),
            breakdown ? sql`${group} is not null` : undefined,
            ...query.filters.map(filterCondition)
          )
        )
        .groupBy(sql`1`, sql`2`)

      const callsByGroup = new Map<string, number>()
      for (const result of results) {
        callsByGroup.set(
          result.group,
          (callsByGroup.get(result.group) ?? 0) + result.calls
        )
      }
      const keys = [...callsByGroup.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, breakdown ? MAX_BREAKDOWN_SERIES : 1)
        .map(([key]) => key)

      const agents =
        breakdown?.dimension === "agent" && keys.length > 0
          ? await db
              .select({ id: agentsTable.id, name: agentsTable.name })
              .from(agentsTable)
              .where(
                and(
                  eq(agentsTable.organizationId, organizationId),
                  inArray(agentsTable.id, keys)
                )
              )
          : []
      const series = breakdown
        ? keys.map((key) => ({
            key,
            label: agents.find((agent) => agent.id === key)?.name ?? null,
          }))
        : [{ key: "value", label: null }]

      const buckets = granularity
        ? (
            await db.execute<{ bucket: string }>(
              sql`select to_char(series, 'YYYY-MM-DD"T"HH24:MI:SS') as bucket from generate_series(date_trunc(${granularity}, ${from}::timestamptz at time zone ${timeZone}), date_trunc(${granularity}, (${to}::timestamptz - interval '1 millisecond') at time zone ${timeZone}), ('1 ' || ${granularity})::interval) as series`
            )
          ).rows.map((row) => row.bucket)
        : [null]
      const emptyValue = query.aggregation === "count" ? 0 : null

      return c.json({
        series,
        rows: buckets.map((bucketKey) => ({
          bucket: bucketKey,
          values: Object.fromEntries(
            series.map(({ key }) => [
              key,
              results.find(
                (result) => result.bucket === bucketKey && result.group === key
              )?.value ?? emptyValue,
            ])
          ),
        })),
      } satisfies AnalyticsQueryResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to run analytics query")
      return c.json({ error: t(locale, "analytics.query_failed") }, 500)
    }
  }
)

analyticsRoutes.get(
  "/dashboards",
  requireOrganization,
  requirePermission({ analytics: ["read"] }),
  async (c) => {
    const organizationId = c.get("organizationId")
    const locale = c.get("locale")

    try {
      const dashboards = await db
        .select(dashboardColumns)
        .from(analyticsDashboardsTable)
        .where(eq(analyticsDashboardsTable.organizationId, organizationId))
        .orderBy(
          analyticsDashboardsTable.position,
          analyticsDashboardsTable.createdAt
        )

      return c.json(dashboards satisfies AnalyticsDashboardListResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to load analytics dashboards")
      return c.json({ error: t(locale, "analytics.list_failed") }, 500)
    }
  }
)

analyticsRoutes.post(
  "/dashboards",
  requireOrganization,
  requirePermission({ analytics: ["create"] }),
  validatorI18n("json", createAnalyticsDashboardRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const locale = c.get("locale")
    const { name } = c.req.valid("json")

    try {
      const [dashboard] = await db
        .insert(analyticsDashboardsTable)
        .values({
          id: crypto.randomUUID(),
          organizationId,
          name,
          widgets: [],
          position: sql`(select coalesce(max(${analyticsDashboardsTable.position}) + 1, 0) from ${analyticsDashboardsTable} where ${analyticsDashboardsTable.organizationId} = ${organizationId})`,
        })
        .returning(dashboardColumns)

      return c.json(dashboard satisfies AnalyticsDashboardResponse, 201)
    } catch (error) {
      logger.error({ err: error }, "Failed to create analytics dashboard")
      return c.json({ error: t(locale, "analytics.create_failed") }, 500)
    }
  }
)

analyticsRoutes.put(
  "/dashboards/order",
  requireOrganization,
  requirePermission({ analytics: ["update"] }),
  validatorI18n("json", reorderAnalyticsDashboardsRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const locale = c.get("locale")
    const { ids } = c.req.valid("json")

    try {
      await db.transaction(async (tx) => {
        for (const [position, id] of ids.entries()) {
          await tx
            .update(analyticsDashboardsTable)
            .set({ position })
            .where(
              and(
                eq(analyticsDashboardsTable.id, id),
                eq(analyticsDashboardsTable.organizationId, organizationId)
              )
            )
        }
      })

      return c.json({ ids } satisfies ReorderAnalyticsDashboardsResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to reorder analytics dashboards")
      return c.json({ error: t(locale, "analytics.update_failed") }, 500)
    }
  }
)

analyticsRoutes.patch(
  "/dashboards/:id",
  requireOrganization,
  requirePermission({ analytics: ["update"] }),
  validatorI18n("param", analyticsDashboardParamsSchema),
  validatorI18n("json", updateAnalyticsDashboardRequestSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const locale = c.get("locale")
    const { id } = c.req.valid("param")
    const payload = c.req.valid("json")

    try {
      const [dashboard] = await db
        .update(analyticsDashboardsTable)
        .set({ ...payload, updatedAt: new Date() })
        .where(
          and(
            eq(analyticsDashboardsTable.id, id),
            eq(analyticsDashboardsTable.organizationId, organizationId)
          )
        )
        .returning(dashboardColumns)

      if (!dashboard) {
        return c.json({ error: t(locale, "analytics.not_found") }, 404)
      }

      return c.json(dashboard satisfies AnalyticsDashboardResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to update analytics dashboard")
      return c.json({ error: t(locale, "analytics.update_failed") }, 500)
    }
  }
)

analyticsRoutes.delete(
  "/dashboards/:id",
  requireOrganization,
  requirePermission({ analytics: ["delete"] }),
  validatorI18n("param", analyticsDashboardParamsSchema),
  async (c) => {
    const organizationId = c.get("organizationId")
    const locale = c.get("locale")
    const { id } = c.req.valid("param")

    try {
      const [dashboard] = await db
        .delete(analyticsDashboardsTable)
        .where(
          and(
            eq(analyticsDashboardsTable.id, id),
            eq(analyticsDashboardsTable.organizationId, organizationId)
          )
        )
        .returning({ id: analyticsDashboardsTable.id })

      if (!dashboard) {
        return c.json({ error: t(locale, "analytics.not_found") }, 404)
      }

      return c.json(dashboard satisfies DeleteAnalyticsDashboardResponse)
    } catch (error) {
      logger.error({ err: error }, "Failed to delete analytics dashboard")
      return c.json({ error: t(locale, "analytics.delete_failed") }, 500)
    }
  }
)
